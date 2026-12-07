from __future__ import annotations

import json
from pathlib import Path

from typer.testing import CliRunner

from noesis_lineage.catalog.source import CatalogData, ColumnRow, ModuleRow, ObjectRow
from noesis_lineage.cli import app
from noesis_lineage.graph import GraphOptions, build_graph
from noesis_lineage.impact import compute_impact
from noesis_lineage.validate import validate_graph


def _build(
    objects: list[ObjectRow],
    columns: list[ColumnRow],
    modules: list[ModuleRow],
) -> dict:
    data = CatalogData(
        database_name="AppDb",
        server_version="Microsoft SQL Server 2022",
        objects=objects,
        columns=columns,
        row_counts=[],
        modules=modules,
        dependencies=[],
        foreign_keys=[],
        synonyms=[],
    )
    graph = build_graph(data, GraphOptions()).graph
    validate_graph(graph)
    return graph


def test_column_lineage_view_cte_transform_and_aggregate() -> None:
    graph = _build(
        objects=[
            ObjectRow("dbo", "orders", "U"),
            ObjectRow("dbo", "v_customer_totals", "V"),
        ],
        columns=[
            ColumnRow("dbo", "orders", "customer_id", "int", False),
            ColumnRow("dbo", "orders", "qty", "int", False),
            ColumnRow("dbo", "orders", "unit_price", "decimal", False),
        ],
        modules=[
            ModuleRow(
                "dbo",
                "v_customer_totals",
                """CREATE VIEW dbo.v_customer_totals AS
WITH base AS (
  SELECT o.customer_id, o.qty * o.unit_price AS line_amount
  FROM dbo.orders o
)
SELECT b.customer_id AS cust_id, SUM(b.line_amount) AS total_spend
FROM base b
GROUP BY b.customer_id""",
            )
        ],
    )
    col_edges = {(e["fromColumn"], e["toColumn"]): e for e in graph["columnEdges"]}
    assert col_edges[("customer_id", "cust_id")]["kind"] == "direct"
    assert col_edges[("qty", "total_spend")]["kind"] == "aggregate"
    assert col_edges[("unit_price", "total_spend")]["kind"] == "aggregate"
    assert col_edges[("unit_price", "total_spend")]["toNode"] == "[dbo].[v_customer_totals]"


def test_column_lineage_proc_insert_temp_update_and_star() -> None:
    graph = _build(
        objects=[
            ObjectRow("dbo", "orders", "U"),
            ObjectRow("dbo", "order_audit", "U"),
            ObjectRow("dbo", "order_summary", "U"),
            ObjectRow("dbo", "usp_etl", "P"),
        ],
        columns=[
            ColumnRow("dbo", "orders", "id", "int", False),
            ColumnRow("dbo", "orders", "amount", "decimal", False),
            ColumnRow("dbo", "order_audit", "id", "int", False),
            ColumnRow("dbo", "order_audit", "amount", "decimal", False),
            ColumnRow("dbo", "order_summary", "order_id", "int", False),
            ColumnRow("dbo", "order_summary", "doubled_amount", "decimal", False),
        ],
        modules=[
            ModuleRow(
                "dbo",
                "usp_etl",
                """CREATE PROCEDURE dbo.usp_etl AS
BEGIN
  SELECT o.id, o.amount * 2 AS doubled INTO #stage FROM dbo.orders o;
  INSERT INTO dbo.order_summary (order_id, doubled_amount)
  SELECT s.id, s.doubled FROM #stage s;
  INSERT INTO dbo.order_audit
  SELECT o.* FROM dbo.orders o;
  UPDATE oa SET oa.amount = o.amount + 1
  FROM dbo.order_audit oa
  JOIN dbo.orders o ON o.id = oa.id;
END""",
            )
        ],
    )
    triples = {
        (e["fromNode"], e["fromColumn"], e["toNode"], e["toColumn"], e["kind"])
        for e in graph["columnEdges"]
    }
    assert ("[dbo].[orders]", "id", "[dbo].[order_summary]", "order_id", "direct") in triples
    assert (
        "[dbo].[orders]",
        "amount",
        "[dbo].[order_summary]",
        "doubled_amount",
        "transform",
    ) in triples
    assert ("[dbo].[orders]", "id", "[dbo].[order_audit]", "id", "direct") in triples
    assert ("[dbo].[orders]", "amount", "[dbo].[order_audit]", "amount", "transform") in triples


def test_compute_impact_transitive_and_cli(tmp_path: Path) -> None:
    graph = _build(
        objects=[
            ObjectRow("dbo", "raw_orders", "U"),
            ObjectRow("dbo", "v_clean_orders", "V"),
            ObjectRow("dbo", "v_exec_kpi", "V"),
        ],
        columns=[
            ColumnRow("dbo", "raw_orders", "price", "decimal", False),
            ColumnRow("dbo", "raw_orders", "qty", "int", False),
        ],
        modules=[
            ModuleRow(
                "dbo",
                "v_clean_orders",
                "CREATE VIEW dbo.v_clean_orders AS SELECT r.price * r.qty AS net_rev FROM dbo.raw_orders r",
            ),
            ModuleRow(
                "dbo",
                "v_exec_kpi",
                "CREATE VIEW dbo.v_exec_kpi AS SELECT SUM(c.net_rev) AS mrr FROM dbo.v_clean_orders c",
            ),
        ],
    )
    res = compute_impact(graph, "dbo.raw_orders", column="price", direction="down")
    assert [(h.depth, h.to_node, h.to_column, h.kind) for h in res.hops] == [
        (1, "[dbo].[v_clean_orders]", "net_rev", "transform"),
        (2, "[dbo].[v_exec_kpi]", "mrr", "aggregate"),
    ]

    up = compute_impact(graph, "dbo.v_exec_kpi", column="mrr", direction="up")
    assert {h.to_node for h in up.hops} == {"[dbo].[v_clean_orders]", "[dbo].[raw_orders]"}

    lineage_file = tmp_path / "lineage.json"
    lineage_file.write_text(json.dumps(graph), encoding="utf-8")
    out = CliRunner().invoke(
        app,
        ["impact", "dbo.raw_orders", "-i", str(lineage_file), "-c", "price", "--json"],
    )
    assert out.exit_code == 0, out.output
    payload = json.loads(out.stdout)
    assert payload["affectedNodes"] == ["[dbo].[v_clean_orders]", "[dbo].[v_exec_kpi]"]
