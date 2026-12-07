from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest
from typer.testing import CliRunner

from noesis_lineage import cli as cli_module
from noesis_lineage.catalog.postgres import PgConnectionSettings, PostgresCatalogSource
from noesis_lineage.catalog.source import (
    CatalogData,
    ColumnRow,
    ForeignKeyRow,
    ModuleRow,
    ObjectRow,
)
from noesis_lineage.cli import app
from noesis_lineage.graph import GraphOptions, build_graph
from noesis_lineage.validate import validate_graph


def _pg_build(
    objects: list[ObjectRow],
    columns: list[ColumnRow],
    modules: list[ModuleRow],
    fks: list[ForeignKeyRow] | None = None,
) -> dict[str, Any]:
    data = CatalogData(
        database_name="analytics",
        server_version="PostgreSQL 16.4 on x86_64-pc-linux-gnu",
        objects=objects,
        columns=columns,
        row_counts=[],
        modules=modules,
        dependencies=[],
        foreign_keys=fks or [],
        synonyms=[],
    )
    graph = build_graph(data, GraphOptions(dialect="postgres")).graph
    validate_graph(graph)
    return graph


def test_postgres_views_matviews_and_sql_functions() -> None:
    graph = _pg_build(
        objects=[
            ObjectRow("public", "customers", "U"),
            ObjectRow("public", "orders", "U"),
            ObjectRow("analytics", "mv_customer_orders", "V"),
            ObjectRow("analytics", "calc_discount", "FN"),
            ObjectRow("public", "v_vip_orders", "V"),
        ],
        columns=[
            ColumnRow("public", "customers", "id", "integer", False),
            ColumnRow("public", "customers", "tier", "text", False),
            ColumnRow("public", "orders", "id", "integer", False),
            ColumnRow("public", "orders", "customer_id", "integer", False),
            ColumnRow("public", "orders", "amount", "numeric(12,2)", False),
        ],
        modules=[
            ModuleRow(
                "analytics",
                "calc_discount",
                """CREATE OR REPLACE FUNCTION analytics.calc_discount(p_amount numeric)
 RETURNS numeric
 LANGUAGE sql
AS $function$
  SELECT p_amount * 0.9;
$function$""",
            ),
            ModuleRow(
                "analytics",
                "mv_customer_orders",
                """CREATE MATERIALIZED VIEW analytics.mv_customer_orders AS
SELECT o.id AS order_id, o.customer_id, analytics.calc_discount(o.amount) AS net_amount
FROM public.orders o
JOIN public.customers c ON c.id = o.customer_id
WHERE c.tier = 'vip'""",
            ),
            # Simulate raw query string (e.g. direct pg_get_viewdef output) + default public schema
            ModuleRow(
                "public",
                "v_vip_orders",
                "SELECT m.order_id, SUM(m.net_amount) AS total_spent FROM analytics.mv_customer_orders m GROUP BY m.order_id",
            ),
        ],
    )

    edges = {(e["from"], e["to"], e["kind"]) for e in graph["edges"]}
    assert ("[public].[orders]", "[analytics].[mv_customer_orders]", "reads") in edges
    assert ("[public].[customers]", "[analytics].[mv_customer_orders]", "reads") in edges
    assert ("[analytics].[mv_customer_orders]", "[analytics].[calc_discount]", "calls") in edges
    assert ("[analytics].[mv_customer_orders]", "[public].[v_vip_orders]", "reads") in edges

    col_triples = {
        (e["fromNode"], e["fromColumn"], e["toNode"], e["toColumn"], e["kind"])
        for e in graph["columnEdges"]
    }
    assert (
        "[public].[orders]",
        "amount",
        "[analytics].[mv_customer_orders]",
        "net_amount",
        "transform",
    ) in col_triples
    assert (
        "[analytics].[mv_customer_orders]",
        "net_amount",
        "[public].[v_vip_orders]",
        "total_spent",
        "aggregate",
    ) in col_triples


def test_postgres_plpgsql_return_query_perform_into_var_and_dynamic_sql() -> None:
    graph = _pg_build(
        objects=[
            ObjectRow("public", "events", "U"),
            ObjectRow("public", "daily_rollup", "U"),
            ObjectRow("public", "log_audit", "FN"),
            ObjectRow("public", "fn_rollup", "IF"),
            ObjectRow("public", "c_native_fn", "FN"),
        ],
        columns=[
            ColumnRow("public", "events", "org_id", "uuid", False),
            ColumnRow("public", "events", "score", "integer", False),
            ColumnRow("public", "daily_rollup", "org_id", "uuid", False),
            ColumnRow("public", "daily_rollup", "total_score", "bigint", False),
        ],
        modules=[
            ModuleRow(
                "public",
                "log_audit",
                """CREATE OR REPLACE FUNCTION public.log_audit() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  RETURN;
END;
$$""",
            ),
            ModuleRow(
                "public",
                "fn_rollup",
                """CREATE OR REPLACE FUNCTION public.fn_rollup(p_org uuid)
 RETURNS TABLE(org_id uuid, total_score bigint)
 LANGUAGE plpgsql
AS $body$
DECLARE
  v_count bigint := 0;
BEGIN
  SELECT COUNT(*) INTO v_count FROM events e WHERE e.org_id = p_org;
  PERFORM public.log_audit();
  INSERT INTO daily_rollup (org_id, total_score)
  SELECT e.org_id, SUM(e.score) FROM events e GROUP BY e.org_id;
  RETURN QUERY
  SELECT r.org_id, r.total_score FROM daily_rollup r WHERE r.org_id = p_org;
END;
$body$""",
            ),
            ModuleRow(
                "public",
                "c_native_fn",
                "CREATE FUNCTION public.c_native_fn() RETURNS int LANGUAGE c AS 'libfoo', 'fn'",
            ),
        ],
    )

    node_ids = {n["id"] for n in graph["nodes"]}
    # Local PL/pgSQL scalar target `v_count` must NOT be synthesized as a fake table!
    assert "[public].[v_count]" not in node_ids

    edges = {(e["from"], e["to"], e["kind"]) for e in graph["edges"]}
    assert ("[public].[events]", "[public].[fn_rollup]", "reads") in edges
    assert ("[public].[fn_rollup]", "[public].[log_audit]", "calls") in edges
    assert ("[public].[fn_rollup]", "[public].[daily_rollup]", "writes") in edges
    assert ("[public].[daily_rollup]", "[public].[fn_rollup]", "reads") in edges

    c_node = next(n for n in graph["nodes"] if n["id"] == "[public].[c_native_fn]")
    assert c_node["parseStatus"] == "failed"


class _FakePgCursor:
    def __init__(self) -> None:
        self.executed: list[str] = []
        self._last_sql = ""

    def execute(self, sql: str, _params: Any = None) -> None:
        self.executed.append(sql)
        self._last_sql = sql

    def fetchall(self) -> list[tuple[Any, ...]]:
        sql = self._last_sql
        if "SELECT version()" in sql:
            return [("PostgreSQL 16.4",)]
        if "current_database()" in sql:
            return [("app_pg",)]
        if "AS type_code" in sql:
            return [("public", "orders", "U"), ("public", "v_orders", "V")]
        if "format_type" in sql:
            return [("public", "orders", "id", "integer", False)]
        if "pg_constraint" in sql:
            return []
        if "pg_get_functiondef" in sql:
            return [("public", "v_orders", "CREATE VIEW public.v_orders AS SELECT id FROM orders")]
        if "pg_depend" in sql:
            return [("public", "v_orders", "public", "orders")]
        return []


class _FakePgConn:
    def __init__(self) -> None:
        self.autocommit = False
        self.cur = _FakePgCursor()
        self.closed = False

    def cursor(self) -> _FakePgCursor:
        return self.cur

    def close(self) -> None:
        self.closed = True


@pytest.mark.usefixtures("no_network")
def test_postgres_catalog_reader_and_cli_scan(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    fake_conn = _FakePgConn()
    source = PostgresCatalogSource(
        PgConnectionSettings(host="localhost", database="app_pg", user="readonly", password="pw"),
        connect=lambda **_kwargs: fake_conn,
    )
    data = source.read(schemas=["public"], row_counts=False, max_objects=100)
    assert fake_conn.closed
    assert any("TRANSACTION READ ONLY" in s for s in fake_conn.cur.executed)
    assert data.database_name == "app_pg"
    assert len(data.modules) == 1

    monkeypatch.setattr(cli_module, "make_pg_source", lambda _s: source)
    monkeypatch.setenv("NOESIS_PG_PASSWORD", "pw")
    out_path = tmp_path / "pg_lineage.json"
    res = CliRunner().invoke(
        app,
        [
            "scan",
            "--dialect",
            "postgres",
            "--server",
            "localhost",
            "--database",
            "app_pg",
            "--user",
            "readonly",
            "-o",
            str(out_path),
        ],
    )
    assert res.exit_code == 0, res.output
    graph = json.loads(out_path.read_text(encoding="utf-8"))
    validate_graph(graph)
    assert "[public].[v_orders]" in {n["id"] for n in graph["nodes"]}

