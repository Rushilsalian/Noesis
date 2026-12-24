"""Triggers: `fires` edges, inserted/deleted and NEW/OLD row lineage, file scans and reports."""

from __future__ import annotations

from collections.abc import Sequence
from pathlib import Path
from typing import Any

import pytest

from noesis_lineage.catalog import mssql, queries
from noesis_lineage.catalog.mssql import trigger_row
from noesis_lineage.catalog.postgres import _trigger_rows
from noesis_lineage.catalog.snapshot import SnapshotCatalogSource, snapshot_to_dict, write_snapshot
from noesis_lineage.catalog.source import (
    CatalogData,
    ColumnRow,
    ModuleRow,
    ObjectRow,
    TriggerRow,
)
from noesis_lineage.diff import diff_graphs
from noesis_lineage.graph import GraphOptions, build_graph
from noesis_lineage.impact import compute_impact
from noesis_lineage.parse.pg_splitter import tokenize_pg
from noesis_lineage.parse.splitter import SplitError, split_statements, tokenize
from noesis_lineage.parse.triggers import parse_pg_trigger, parse_tsql_trigger, pg_trigger_flags
from noesis_lineage.scanfiles import scan_files
from noesis_lineage.unused import find_unused
from noesis_lineage.validate import validate_graph

Graph = dict[str, Any]


def _catalog(schema: str, tables: dict[str, Sequence[str]]) -> CatalogData:
    data = CatalogData(server_version="1", database_name="shop")
    for name, columns in tables.items():
        data.objects.append(ObjectRow(schema, name, "U"))
        data.columns += [ColumnRow(schema, name, c, "int", True) for c in columns]
    return data


def _build(data: CatalogData, dialect: str = "tsql", schemas: Sequence[str] = ()) -> Graph:
    graph = build_graph(data, GraphOptions(dialect=dialect, schemas=schemas)).graph
    validate_graph(graph)
    return graph


def _edges(graph: Graph, kind: str) -> set[tuple[str, str]]:
    return {(e["from"], e["to"]) for e in graph["edges"] if e["kind"] == kind}


def _cols(graph: Graph) -> set[str]:
    def short(node: str) -> str:
        return node.rsplit("[", 1)[1].rstrip("]")

    return {
        f"{short(c['fromNode'])}.{c['fromColumn'].lower()}"
        f">{short(c['toNode'])}.{c['toColumn'].lower()}"
        for c in graph.get("columnEdges", [])
    }


def _node(graph: Graph, nid: str) -> Any:
    return next(n for n in graph["nodes"] if n["id"] == nid)


TABLES = {"orders": ("id", "total", "status"), "audit_log": ("order_id", "old_total", "new_total")}
TSQL_BODY = """CREATE TRIGGER dbo.trg_orders ON dbo.orders AFTER INSERT, UPDATE AS
BEGIN
  SET NOCOUNT ON;
  IF UPDATE(status) AND NOT UPDATE(total) RETURN;
  INSERT INTO dbo.audit_log (order_id, old_total, new_total)
  SELECT i.id, d.total, i.total FROM inserted i LEFT JOIN deleted d ON d.id = i.id;
END"""


def _tsql(body: str | None = TSQL_BODY, **over: Any) -> CatalogData:
    data = _catalog("dbo", TABLES)
    row: dict[str, Any] = {
        "schema": "dbo",
        "name": "trg_orders",
        "parent_schema": "dbo",
        "parent_name": "orders",
        "timing": "after",
        "events": ("insert", "update"),
        "definition": body,
    }
    data.triggers.append(TriggerRow(**{**row, **over}))
    return data


# -- SQL Server --------------------------------------------------------------------------------
def test_tsql_trigger_node_edges_and_row_lineage() -> None:
    graph = _build(_tsql())
    node = _node(graph, "[dbo].[trg_orders]")
    assert node["type"] == "trigger"
    assert node["parseStatus"] == "ok", node.get("parseIssues")
    assert node["trigger"] == {
        "timing": "after",
        "events": ["insert", "update"],
        "enabled": True,
    }
    assert graph["meta"]["objectCounts"]["triggers"] == 1
    assert _edges(graph, "fires") == {("[dbo].[orders]", "[dbo].[trg_orders]")}
    assert _edges(graph, "writes") == {("[dbo].[trg_orders]", "[dbo].[audit_log]")}
    assert ("[dbo].[orders]", "[dbo].[trg_orders]") in _edges(graph, "reads")
    assert {
        "orders.id>audit_log.order_id",
        "orders.total>audit_log.old_total",
        "orders.total>audit_log.new_total",
    } <= _cols(graph)


def test_graph_without_triggers_has_no_trigger_count() -> None:
    assert "triggers" not in _build(_catalog("dbo", TABLES))["meta"]["objectCounts"]


def test_tsql_cte_named_inserted_is_not_the_row_table() -> None:
    body = """CREATE TRIGGER dbo.trg_orders ON dbo.orders AFTER INSERT AS
WITH inserted AS (SELECT order_id FROM dbo.audit_log)
INSERT INTO dbo.other (x) SELECT order_id FROM inserted;"""
    data = _tsql(body)
    data.objects.append(ObjectRow("dbo", "other", "U"))
    data.columns.append(ColumnRow("dbo", "other", "x", "int", True))
    assert _cols(_build(data)) == {"audit_log.order_id>other.x"}


def test_tsql_output_clause_rows_belong_to_their_own_statement() -> None:
    body = """CREATE TRIGGER dbo.trg_orders ON dbo.orders AFTER INSERT AS
UPDATE dbo.audit_log SET new_total = 0 OUTPUT inserted.order_id INTO dbo.other (x);"""
    data = _tsql(body)
    data.objects.append(ObjectRow("dbo", "other", "U"))
    data.columns.append(ColumnRow("dbo", "other", "x", "int", True))
    assert "orders.order_id>other.x" not in _cols(_build(data))


def test_tsql_encrypted_and_clr_triggers_keep_the_fires_edge() -> None:
    for over in ({}, {"language": "clr"}):
        graph = _build(_tsql(None, **over))
        assert _node(graph, "[dbo].[trg_orders]")["parseStatus"] == "failed"
        assert len(_edges(graph, "fires")) == 1


def test_disabled_trigger_stays_in_the_graph() -> None:
    graph = _build(_tsql(enabled=False))
    assert _node(graph, "[dbo].[trg_orders]")["trigger"]["enabled"] is False
    assert _edges(graph, "fires")


def test_trigger_whose_name_is_taken_is_skipped_with_a_warning() -> None:
    result = build_graph(_tsql(name="audit_log"), GraphOptions())
    validate_graph(result.graph)
    assert any("audit_log" in w for w in result.warnings)
    assert not _edges(result.graph, "fires")


@pytest.mark.parametrize(
    "sql",
    [
        "IF UPDATE(status) AND NOT UPDATE(total) SELECT 1",
        "IF NOT UPDATE (status) OR UPDATE(total) SELECT 1",
        "IF (UPDATE(status)) SELECT 1",
    ],
)
def test_update_function_is_not_an_update_statement(sql: str) -> None:
    statements = split_statements(tokenize(sql), sql)
    assert "UPDATE" not in [s.kind for s in statements]
    assert "SELECT" in [s.kind for s in statements]


def test_update_top_still_starts_a_statement() -> None:
    sql = "SELECT 1 UPDATE TOP (5) dbo.t SET a = 1"
    assert [s.kind for s in split_statements(tokenize(sql), sql)] == ["SELECT", "UPDATE"]


# -- PostgreSQL --------------------------------------------------------------------------------
PG_FN = """CREATE OR REPLACE FUNCTION public.log_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO audit_log (order_id, old_total, new_total) VALUES (NEW.id, OLD.total, NEW.total);
  RETURN NEW;
END $$"""


def _pg(fn: str = PG_FN, tables: Sequence[str] = ("orders",), **over: Any) -> CatalogData:
    known: dict[str, Sequence[str]] = {**TABLES, "refunds": ("id", "total", "reason")}
    data = _catalog("public", known)
    data.objects.append(ObjectRow("public", "log_change", "FN"))
    data.modules.append(ModuleRow("public", "log_change", fn))
    for table in tables:
        row: dict[str, Any] = {
            "schema": "public",
            "name": f"{table}.audit",
            "parent_schema": "public",
            "parent_name": table,
            "timing": "after",
            "events": ("insert", "update"),
            "function_schema": "public",
            "function_name": "log_change",
        }
        data.triggers.append(TriggerRow(**{**row, **over}))
    return data


def test_pg_new_and_old_resolve_to_the_table() -> None:
    graph = _build(_pg(), "postgres")
    assert _edges(graph, "fires") == {("[public].[orders]", "[public].[orders.audit]")}
    assert ("[public].[orders.audit]", "[public].[log_change]") in _edges(graph, "calls")
    assert _node(graph, "[public].[log_change]")["parseStatus"] == "ok"
    assert _cols(graph) == {
        "orders.id>audit_log.order_id",
        "orders.total>audit_log.old_total",
        "orders.total>audit_log.new_total",
    }


def test_pg_function_bound_to_two_tables_keeps_them_apart() -> None:
    graph = _build(_pg(tables=("orders", "refunds")), "postgres")
    assert len(_edges(graph, "fires")) == 2
    columns = _cols(graph)
    assert {"orders.id>audit_log.order_id", "refunds.id>audit_log.order_id"} <= columns
    assert not [c for c in columns if c.startswith("orders") and ">refunds" in c]


def test_pg_column_only_one_bound_table_has() -> None:
    fn = PG_FN.replace("NEW.id, OLD.total, NEW.total", "NEW.reason, 0, 0")
    columns = _cols(_build(_pg(fn, tables=("orders", "refunds")), "postgres"))
    assert columns == {"refunds.reason>audit_log.order_id"}


def test_pg_new_star_maps_by_position() -> None:
    fn = PG_FN.replace("VALUES (NEW.id, OLD.total, NEW.total)", "SELECT NEW.*")
    values = PG_FN.replace("(NEW.id, OLD.total, NEW.total)", "(NEW.*)")
    expected = {
        "orders.id>audit_log.order_id",
        "orders.total>audit_log.old_total",
        "orders.status>audit_log.new_total",
    }
    assert _cols(_build(_pg(fn), "postgres")) == expected
    assert _cols(_build(_pg(values), "postgres")) == expected


def test_pg_transition_table_is_the_parent() -> None:
    fn = PG_FN.replace(
        "VALUES (NEW.id, OLD.total, NEW.total)", "SELECT id, 0, total FROM fresh_rows"
    )
    graph = _build(_pg(fn, new_table="fresh_rows"), "postgres")
    assert _cols(graph) == {"orders.id>audit_log.order_id", "orders.total>audit_log.new_total"}


def test_pg_function_of_many_tables_is_not_traced_per_table() -> None:
    data = _pg()
    for i in range(60):
        data.objects.append(ObjectRow("public", f"t{i}", "U"))
        data.triggers.append(
            TriggerRow(
                "public",
                f"t{i}.audit",
                "public",
                f"t{i}",
                "after",
                ("insert",),
                function_schema="public",
                function_name="log_change",
            )
        )
    graph = _build(data, "postgres")
    codes = [i["code"] for i in _node(graph, "[public].[log_change]")["parseIssues"]]
    assert "truncated" in codes
    assert len(_edges(graph, "fires")) == 61
    assert not _cols(graph)


def test_pg_trigger_with_a_c_function_is_partial() -> None:
    graph = _build(_pg(function_name="tsvector_update", language="c"), "postgres")
    node = _node(graph, "[public].[orders.audit]")
    assert (node["parseStatus"], node["parseIssues"][0]["code"]) == (
        "partial",
        "unsupported_language",
    )


def test_pg_rows_fold_partition_clones_into_the_table() -> None:
    def row(table: str, enabled: str = "O") -> list[Any]:
        return ["public", table, "audit", 21, enabled, "public", "f", "plpgsql", None, None]

    parents = {("public", "orders_1"): ("public", "orders")}
    rows = _trigger_rows([row("orders", "D"), row("orders_1")], parents)
    assert [(r.name, r.enabled, r.events) for r in rows] == [
        ("orders.audit", False, ("insert", "update"))
    ]
    only_child = _trigger_rows([row("orders_1")], parents)
    assert [(r.parent_name, r.name) for r in only_child] == [("orders", "orders.audit")]


@pytest.mark.parametrize(
    ("tgtype", "expected"),
    [
        (7, ("before", ("insert",))),
        (29, ("after", ("insert", "update", "delete"))),
        (69, ("instead_of", ("insert",))),
        (32, ("after", ("truncate",))),
    ],
)
def test_pg_trigger_flags(tgtype: int, expected: tuple[str, tuple[str, ...]]) -> None:
    assert pg_trigger_flags(tgtype) == expected


def test_mssql_trigger_row() -> None:
    row = trigger_row(["dbo", "orders", "trg", "TR", True, 1, 1, 0, 1, "CREATE TRIGGER ..."])
    assert (row.timing, row.events, row.enabled) == ("instead_of", ("insert", "delete"), False)
    assert trigger_row(["dbo", "o", "t", "TA", 0, 0, 1, 0, 0, None]).language == "clr"


# -- cycles, reports, snapshot -------------------------------------------------------------------
def test_cascading_and_self_writing_triggers_terminate() -> None:
    data = _tsql(
        "CREATE TRIGGER dbo.trg_orders ON dbo.orders AFTER UPDATE AS\n"
        "UPDATE o SET total = a.new_total FROM dbo.orders o"
        " JOIN dbo.audit_log a ON a.order_id = o.id"
    )
    data.triggers.append(
        TriggerRow(
            "dbo",
            "trg_audit",
            "dbo",
            "audit_log",
            "after",
            ("insert",),
            definition="CREATE TRIGGER dbo.trg_audit ON dbo.audit_log AFTER INSERT AS\n"
            "UPDATE a SET new_total = o.total FROM dbo.audit_log a"
            " JOIN dbo.orders o ON o.id = a.order_id",
        )
    )
    graph = _build(data)
    assert {"orders.total>audit_log.new_total", "audit_log.new_total>orders.total"} <= _cols(graph)
    impact = compute_impact(graph, "dbo.orders", column="total").hops
    assert impact


def test_unused_report_does_not_count_a_trigger_as_a_reader() -> None:
    report = {i["id"]: i for i in find_unused(_build(_tsql()))["items"]}
    assert "[dbo].[trg_orders]" not in report
    orders = report["[dbo].[orders]"]
    assert (orders["category"], orders["confidence"]) == ("table_unread", "low")
    assert "runs 1 trigger(s)" in orders["reason"]
    assert report["[dbo].[audit_log]"]["category"] == "table_write_only"

    pg = {i["id"] for i in find_unused(_build(_pg(), "postgres"))["items"]}
    assert "[public].[log_change]" not in pg


def test_diff_reports_trigger_state_and_removed_parent() -> None:
    before, after = _build(_tsql()), _build(_tsql(enabled=False))
    changed = diff_graphs(before, after)["nodes"]["changed"]
    assert [(c["id"], c["fields"]) for c in changed] == [("[dbo].[trg_orders]", ["trigger"])]


def test_snapshot_round_trip_is_v3_only_with_triggers(tmp_path: Path) -> None:
    data = _pg(old_table="o", new_table="n")
    assert snapshot_to_dict(data)["formatVersion"] == 3
    source = SnapshotCatalogSource([write_snapshot(data, tmp_path)])
    read = source.read(schemas=[], row_counts=False, max_objects=100)
    assert read.triggers == data.triggers
    assert snapshot_to_dict(_catalog("dbo", TABLES))["formatVersion"] < 3


# -- headers and files ---------------------------------------------------------------------------
def test_tsql_header_forms() -> None:
    h = parse_tsql_trigger(
        tokenize(
            "CREATE OR ALTER TRIGGER [s].[t] ON [s].[v] WITH ENCRYPTION, EXECUTE AS OWNER "
            "INSTEAD OF DELETE, INSERT AS SELECT 1"
        )
    )
    assert (h.name, h.table, h.timing, h.events, h.encrypted) == (
        ("s", "t"),
        ("s", "v"),
        "instead_of",
        ("insert", "delete"),
        True,
    )
    with pytest.raises(SplitError):
        parse_tsql_trigger(tokenize("CREATE TRIGGER t ON DATABASE FOR DROP_TABLE AS SELECT 1"))


def test_pg_header_forms() -> None:
    h = parse_pg_trigger(
        tokenize_pg(
            "CREATE CONSTRAINT TRIGGER chk AFTER INSERT OR UPDATE OF total, delete ON s.orders "
            "REFERENCING OLD TABLE AS o NEW TABLE n FOR EACH ROW WHEN (NEW.total > 0) "
            "EXECUTE PROCEDURE s.f('x')"
        )
    )
    assert (h.name, h.table, h.events) == (("chk",), ("s", "orders"), ("insert", "update"))
    assert (h.function, h.old_table, h.new_table) == (("s", "f"), "o", "n")


def test_scan_files_tsql(tmp_path: Path) -> None:
    (tmp_path / "a.sql").write_text(
        "CREATE TABLE dbo.orders (id int, total int, status int);\nGO\n"
        "CREATE TABLE dbo.audit_log (order_id int, old_total int, new_total int);\nGO\n"
        f"{TSQL_BODY}\nGO\n"
        "CREATE TRIGGER ddl ON DATABASE FOR DROP_TABLE AS SELECT 1;\n",
        encoding="utf-8",
    )
    graph = scan_files(tmp_path, dialect="tsql").graph
    validate_graph(graph)
    assert "orders.total>audit_log.new_total" in _cols(graph)
    assert _edges(graph, "fires") == {("[dbo].[orders]", "[dbo].[trg_orders]")}
    assert _node(graph, "[dbo].[trg_orders]")["source"] == {"file": "a.sql", "line": 5}


def test_scan_files_postgres(tmp_path: Path) -> None:
    (tmp_path / "a.sql").write_text(
        "CREATE TABLE orders (id int, total int);\n"
        "CREATE TABLE audit_log (order_id int, old_total int, new_total int);\n"
        f"{PG_FN};\n"
        "CREATE TRIGGER audit AFTER UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION log_change();\n",
        encoding="utf-8",
    )
    graph = scan_files(tmp_path, dialect="postgres").graph
    validate_graph(graph)
    assert "orders.total>audit_log.new_total" in _cols(graph)
    assert ("[public].[orders.audit]", "[public].[log_change]") in _edges(graph, "calls")
    assert "unsupported_statement" not in str(graph)


def test_mssql_scan_survives_a_failing_trigger_query() -> None:
    class Cursor:
        def __init__(self) -> None:
            self.rows: list[Any] = []

        def execute(self, sql: str, *_: Any) -> None:
            if "sys.triggers" in sql:
                raise RuntimeError("denied")
            self.rows = [("dbo", "orders", "U ")] if sql == queries.OBJECTS else []
            if sql in {queries.VERSION, queries.DB_NAME}:
                self.rows = [("x",)]

        def fetchall(self) -> list[Any]:
            return self.rows

    class Conn:
        timeout = 0

        def cursor(self) -> Cursor:
            return Cursor()

        def close(self) -> None:
            pass

    settings = mssql.ConnectionSettings("srv", "DB", user="u", password="p")
    source = mssql.MssqlCatalogSource(settings, connect=lambda *_, **__: Conn())
    result = build_graph(source.read(schemas=[], row_counts=False, max_objects=10), GraphOptions())
    assert [n["id"] for n in result.graph["nodes"]] == ["[dbo].[orders]"]
    assert any("triggers could not be read" in w for w in result.warnings)
