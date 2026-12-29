"""Primary and foreign key details in the graph (docs/specs/lineage-er-diagram.md)."""

from __future__ import annotations

import copy
from pathlib import Path
from typing import Any

import pytest

from noesis_lineage.catalog.snapshot import SnapshotCatalogSource, write_snapshot
from noesis_lineage.catalog.source import (
    CatalogData,
    ColumnRow,
    ForeignKeyRow,
    ObjectRow,
    PrimaryKeyRow,
    foreign_key_rows,
    primary_key_rows,
)
from noesis_lineage.graph import GraphOptions, build_graph
from noesis_lineage.merge import merge_graphs
from noesis_lineage.scanfiles import scan_files
from noesis_lineage.validate import GraphValidationError, validate_graph


def _data() -> CatalogData:
    data = CatalogData(server_version="x", database_name="db")
    for table, cols in {"orders": "id bill ship", "customer": "id", "line": "o n parent"}.items():
        data.objects.append(ObjectRow("dbo", table, "U"))
        data.columns += [ColumnRow("dbo", table, c, "int", False) for c in cols.split()]
    data.primary_keys = [PrimaryKeyRow("dbo", "line", ("o", "n"))]
    data.foreign_keys = [
        ForeignKeyRow("fk_ship", "dbo", "orders", "dbo", "customer", ("ship",), ("id",)),
        ForeignKeyRow("fk_bill", "dbo", "orders", "dbo", "customer", ("bill",), ("id",)),
        ForeignKeyRow("fk_self", "dbo", "line", "dbo", "line", ("parent", "n"), ("n", "o")),
        ForeignKeyRow("fk_old", "dbo", "line", "dbo", "orders", ("o",)),
    ]
    return data


def _graph(data: CatalogData) -> dict[str, Any]:
    graph = build_graph(data, GraphOptions()).graph
    validate_graph(graph)
    return graph


def _keys(graph: dict[str, Any]) -> dict[str, Any]:
    return {e["id"]: e.get("foreignKeys") for e in graph["edges"] if e["kind"] == "fk"}


def test_every_foreign_key_between_two_tables_is_kept_in_key_order() -> None:
    graph = _graph(_data())
    keys = _keys(graph)
    assert keys["fk:[dbo].[orders]->[dbo].[customer]"] == [
        {"name": "fk_bill", "columns": ["bill"], "refColumns": ["id"]},
        {"name": "fk_ship", "columns": ["ship"], "refColumns": ["id"]},
    ]
    assert keys["fk:[dbo].[line]->[dbo].[line]"] == [
        {"name": "fk_self", "columns": ["parent", "n"], "refColumns": ["n", "o"]}
    ]
    assert keys["fk:[dbo].[line]->[dbo].[orders]"] == [{"name": "fk_old", "columns": ["o"]}]
    nodes = {n["name"]: n for n in graph["nodes"]}
    assert nodes["line"]["primaryKey"] == ["o", "n"]
    assert "primaryKey" not in nodes["orders"]


def test_snapshot_v4_round_trips_and_older_data_keeps_its_version(tmp_path: Path) -> None:
    def read(path: Path) -> CatalogData:
        return SnapshotCatalogSource([path]).read(schemas=[], row_counts=False, max_objects=100)

    data = _data()
    path = write_snapshot(data, tmp_path)
    assert '"formatVersion": 4' in path.read_text(encoding="utf-8")
    back = read(path)
    assert back.primary_keys == data.primary_keys and back.foreign_keys == data.foreign_keys

    data.primary_keys = []
    data.foreign_keys = data.foreign_keys[-1:]
    path = write_snapshot(data, tmp_path)
    text = path.read_text(encoding="utf-8")
    assert '"formatVersion": 1' in text and "refColumns" not in text


def test_key_rows_group_in_order_and_drop_incomplete_references() -> None:
    fks = foreign_key_rows(
        [
            ("f", "s", "t", "s", "p", "a", "x"),
            ("f", "s", "t", "s", "p", "b", ""),
            ("g", "s", "t", "s", "p", "a", "x"),
        ]
    )
    assert [(f.columns, f.ref_columns) for f in fks] == [(("a", "b"), ()), (("a",), ("x",))]
    pks = primary_key_rows([("s", "t", "b"), ("s", "t", "a"), ("s", "u", "id")])
    assert [p.columns for p in pks] == [("b", "a"), ("id",)]


def test_validation_rejects_misplaced_or_uneven_keys() -> None:
    good = _graph(_data())

    def broken(change: Any) -> str:
        graph = copy.deepcopy(good)
        change(graph)
        with pytest.raises(GraphValidationError) as err:
            validate_graph(graph)
        return str(err.value)

    def uneven(g: dict[str, Any]) -> None:
        edge = next(e for e in g["edges"] if e["id"].endswith("[customer]"))
        edge["foreignKeys"][0]["refColumns"] = ["id", "id2"]

    def empty(g: dict[str, Any]) -> None:
        g["nodes"][0]["primaryKey"] = []

    def not_a_table(g: dict[str, Any]) -> None:
        g["nodes"][0].update(type="external", primaryKey=["id"])

    assert "as many columns" in broken(uneven)
    assert "primaryKey" in broken(empty)
    assert "only allowed on table" in broken(not_a_table)


def test_merge_keeps_keys_apart_per_database() -> None:
    graph = _graph(_data())
    merged = merge_graphs([(graph, "one"), (graph, "two")])
    assert len(_keys(merged)["fk:[one].[dbo].[orders]->[one].[dbo].[customer]"]) == 2
    assert sum("primaryKey" in n for n in merged["nodes"]) == 2


@pytest.mark.parametrize(
    ("dialect", "body", "key"),
    [
        ("tsql", "CONSTRAINT pk PRIMARY KEY CLUSTERED ([b] ASC, [a] DESC)", ["b", "a"]),
        ("tsql", "CONSTRAINT pk PRIMARY KEY (b, a)", ["b", "a"]),
        ("postgres", "PRIMARY KEY (b, a)", ["b", "a"]),
        ("mysql", "CONSTRAINT pk PRIMARY KEY (b, a)", ["b", "a"]),
        ("oracle", "CONSTRAINT pk PRIMARY KEY (b)", ["b"]),
        ("snowflake", "PRIMARY KEY (b)", ["b"]),
        ("tsql", "CONSTRAINT uq UNIQUE CLUSTERED (b)", None),
        ("postgres", "UNIQUE (b)", None),
    ],
)
def test_scan_files_reads_table_level_primary_keys(
    tmp_path: Path, dialect: str, body: str, key: list[str] | None
) -> None:
    (tmp_path / "t.sql").write_text(f"CREATE TABLE s.t (a int, b int, {body});", encoding="utf-8")
    graph = scan_files(tmp_path, dialect=dialect).graph
    node = next(n for n in graph["nodes"] if n["name"].lower() == "t")
    assert node.get("primaryKey") == key
    nullable = {c["name"]: c["nullable"] for c in node["columns"]}
    assert nullable == {"a": "a" not in (key or []), "b": "b" not in (key or [])}


def test_keys_the_schema_cannot_hold_are_left_out() -> None:
    long = "c" * 300
    data = _data()
    data.columns.append(ColumnRow("dbo", "line", long, "int", False))
    data.primary_keys = [PrimaryKeyRow("dbo", "line", (long,))]
    data.foreign_keys = [
        ForeignKeyRow("n" * 300, "dbo", "orders", "dbo", "customer", ("ship",), ("id",)),
        ForeignKeyRow("fk_ref", "dbo", "orders", "dbo", "customer", ("bill",), (long,)),
        ForeignKeyRow("fk_col", "dbo", "line", "dbo", "orders", (long,), ("id",)),
    ]
    graph = _graph(data)
    validate_graph(graph)
    assert not any("primaryKey" in n for n in graph["nodes"])
    keys = {e["id"]: e.get("foreignKeys") for e in graph["edges"] if e["kind"] == "fk"}
    assert keys == {
        "fk:[dbo].[orders]->[dbo].[customer]": [
            {"columns": ["ship"], "refColumns": ["id"]},
            {"name": "fk_ref", "columns": ["bill"]},
        ],
        "fk:[dbo].[line]->[dbo].[orders]": None,
    }


def test_keys_on_one_edge_are_limited() -> None:
    data = _data()
    data.foreign_keys = [
        ForeignKeyRow(f"fk_{i:03}", "dbo", "orders", "dbo", "customer", ("ship",), ("id",))
        for i in range(300)
    ]
    graph = _graph(data)
    validate_graph(graph)
    (edge,) = [e for e in graph["edges"] if e["kind"] == "fk"]
    assert [k["name"] for k in edge["foreignKeys"]] == [f"fk_{i:03}" for i in range(256)]
    edge["foreignKeys"].append(edge["foreignKeys"][0])
    with pytest.raises(GraphValidationError, match="more than the limit of 256"):
        validate_graph(graph)
