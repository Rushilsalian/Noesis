"""Large catalogs: parsing stays fast, nothing is lost silently, limits are explained."""

from __future__ import annotations

import copy
import json
import time
from pathlib import Path
from typing import Any

import pytest
from jsonschema import Draft202012Validator

from noesis_lineage import graph as graph_module
from noesis_lineage import scan as scan_module
from noesis_lineage.catalog.mssql import is_timeout
from noesis_lineage.catalog.postgres import PgConnectionSettings, PostgresCatalogSource
from noesis_lineage.catalog.source import (
    CatalogData,
    CatalogError,
    ColumnRow,
    GraphTooLargeError,
    ModuleRow,
    ObjectRow,
    SynonymRow,
    TooManyObjectsError,
    check_object_limit,
)
from noesis_lineage.fastcheck import UnsupportedSchemaError, compile_schema
from noesis_lineage.graph import GraphOptions, GraphResult, build_graph
from noesis_lineage.scan import write_graph
from noesis_lineage.validate import _schema, validate_graph

TABLES = {"a": ["id", "x"], "b": ["id", "x"], "dst": ["id", "x"]}


def _build(
    modules: list[tuple[str, str, str]], *, dialect: str = "tsql", schema: str = "dbo"
) -> GraphResult:
    data = CatalogData(server_version="1", database_name="db", default_schema=schema)
    data.objects = [ObjectRow(schema, t, "U") for t in TABLES]
    data.columns = [ColumnRow(schema, t, c, "int", True) for t, cs in TABLES.items() for c in cs]
    for name, kind, sql in modules:
        data.objects.append(ObjectRow(schema, name, kind))
        data.modules.append(ModuleRow(schema, name, sql))
    result = build_graph(data, GraphOptions(dialect=dialect))
    validate_graph(result.graph)
    return result


def _flows(graph: dict[str, Any]) -> set[tuple[str, str]]:
    return {
        (
            f"{e['fromNode'].split('[')[-1][:-1]}.{e['fromColumn']}",
            f"{e['toNode'].split('[')[-1][:-1]}.{e['toColumn']}",
        )
        for e in graph.get("columnEdges", [])
    }


def _cte_chain() -> str:
    ctes = ["c0 AS (SELECT id, x FROM dbo.a)"] + [
        f"c{i} AS (SELECT l.id, l.x + r.x AS x FROM c{i - 1} l JOIN c{i - 1} r ON l.id = r.id)"
        for i in range(1, 30)
    ]
    return f"CREATE VIEW dbo.m AS WITH {', '.join(ctes)} SELECT id, x FROM c29"


def _nested_scalars() -> str:
    query = "SELECT id, x FROM dbo.a"
    for i in range(14):
        query = f"SELECT id, (SELECT MAX(x) FROM ({query}) s{i}) AS x FROM dbo.b"
    return f"CREATE VIEW dbo.m AS {query}"


EXPLOSIVE = {
    "cte joined to itself": ("V", _cte_chain(), ("a.x", "m.x")),
    "nested scalar subqueries": ("V", _nested_scalars(), ("a.x", "m.x")),
    "temp table fed from itself": (
        "P",
        "CREATE PROC dbo.m AS BEGIN SELECT id, x INTO #t FROM dbo.a;\n"
        + "INSERT INTO #t SELECT id, x FROM #t;\n" * 30
        + "INSERT INTO dbo.dst(id, x) SELECT id, x FROM #t; END",
        ("a.x", "dst.x"),
    ),
    "variables that feed each other": (
        "P",
        "CREATE PROC dbo.m AS DECLARE @a int, @b int; SELECT @b = x FROM dbo.a; SET @a = @b;"
        + " SET @a = @a + @b; SET @b = @a + @b;" * 60
        + " UPDATE dbo.dst SET x = @a;",
        ("a.x", "dst.x"),
    ),
    "union with many arms": (
        "V",
        "CREATE VIEW dbo.m AS " + " UNION ALL ".join(["SELECT id, x FROM dbo.a"] * 600),
        ("a.x", "m.x"),
    ),
}


@pytest.mark.parametrize("name", EXPLOSIVE)
def test_repeated_sources_do_not_multiply(name: str) -> None:
    kind, sql, expected = EXPLOSIVE[name]
    started = time.perf_counter()
    graph = _build([("m", kind, sql)]).graph
    assert time.perf_counter() - started < 10  # these took minutes to years
    assert expected in _flows(graph)


def test_dense_call_graph_keeps_lineage_through_parameters() -> None:
    modules = [("top", "P", "CREATE PROC dbo.top AS DECLARE @v int; SELECT @v = x FROM dbo.a;")]
    modules[0] = (*modules[0][:2], modules[0][2] + "".join(f" EXEC dbo.p0{j} @v;" for j in "0123"))
    for i in range(6):
        for j in range(4):
            calls = "".join(f" EXEC dbo.p{i + 1}{k} @x;" for k in range(4) if i < 5)
            body = "UPDATE dbo.dst SET x = @x;" if i == 5 else ""
            modules.append((f"p{i}{j}", "P", f"CREATE PROC dbo.p{i}{j} @x int AS {body or calls}"))
    result = _build(modules)
    assert ("a.x", "dst.x") in _flows(result.graph)
    assert result.warnings == []


def test_unqualified_table_uses_default_schema_when_name_repeats() -> None:
    data = CatalogData(server_version="1", database_name="db")
    for schema in ("dbo", "s1", "s2"):
        data.objects.append(ObjectRow(schema, "a", "U"))
        data.columns += [ColumnRow(schema, "a", c, "int", True) for c in ("id", "x")]
    data.objects.append(ObjectRow("dbo", "m", "V"))
    data.modules.append(ModuleRow("dbo", "m", "CREATE VIEW dbo.m AS SELECT * FROM a"))
    graph = build_graph(data, GraphOptions()).graph
    assert _flows(graph) == {("a.id", "m.id"), ("a.x", "m.x")}
    assert {e["fromNode"] for e in graph["columnEdges"]} == {"[dbo].[a]"}


def test_star_through_a_synonym_expands_the_real_columns() -> None:
    data = CatalogData(server_version="1", database_name="db")
    data.objects = [ObjectRow("dbo", "a", "U"), ObjectRow("dbo", "m", "V")]
    data.columns = [ColumnRow("dbo", "a", c, "int", True) for c in ("id", "x")]
    data.synonyms = [SynonymRow("dbo", "a_alias", "[dbo].[a]")]
    data.modules = [ModuleRow("dbo", "m", "CREATE VIEW dbo.m AS SELECT * FROM dbo.a_alias")]
    assert _flows(build_graph(data, GraphOptions()).graph) == {("a.id", "m.id"), ("a.x", "m.x")}


def _pg_function(params: str, body: str) -> str:
    return (
        f"CREATE OR REPLACE FUNCTION public.f({params}) RETURNS void LANGUAGE plpgsql "
        f"AS $$ BEGIN {body} END $$"
    )


def test_overloads_are_merged_into_one_node() -> None:
    result = _build(
        [
            ("f", "FN", _pg_function("p int", "INSERT INTO dst(id) SELECT id FROM a;")),
            ("f", "FN", _pg_function("p int, q int", "INSERT INTO dst(x) SELECT x FROM b;")),
        ],
        dialect="postgres",
        schema="public",
    )
    nodes = [n for n in result.graph["nodes"] if n["name"] == "f"]
    assert len(nodes) == 1
    edges = {(e["from"], e["kind"]) for e in result.graph["edges"] if e["to"] == nodes[0]["id"]}
    assert edges >= {("[public].[a]", "reads"), ("[public].[b]", "reads")}
    assert _flows(result.graph) >= {("a.id", "dst.id"), ("b.x", "dst.x")}
    assert result.warnings == []


def test_name_shared_by_a_table_and_a_routine_is_reported() -> None:
    result = _build(
        [("a", "FN", _pg_function("p int", "PERFORM 1;"))], dialect="postgres", schema="public"
    )
    assert [n["type"] for n in result.graph["nodes"] if n["name"] == "a"] == ["table"]
    assert any("share a name" in w for w in result.warnings)


def test_object_limit_counts_only_selected_schemas() -> None:
    objects = [ObjectRow("Big", f"t{i}", "U") for i in range(10)] + [ObjectRow("s", "t", "U")]
    check_object_limit(objects, ["S"], 5, what="database")
    check_object_limit(objects, [], 11, what="database")
    with pytest.raises(TooManyObjectsError, match=r"10 objects.*--schema"):
        check_object_limit(objects, ["big"], 5, what="database")


def test_graph_over_the_format_limit_is_explained(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(graph_module, "max_items", lambda _field: 2)
    with pytest.raises(GraphTooLargeError, match="--schema"):
        _build([])


def test_excess_column_edges_drop_the_longest_chains_first(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    sql = "CREATE VIEW dbo.m AS SELECT id, x FROM dbo.a"
    monkeypatch.setattr(graph_module, "max_items", lambda f: 1 if f == "columnEdges" else 99)
    result = _build([("m", "V", sql)])
    assert len(result.graph["columnEdges"]) == 1
    assert any("column edges were left out" in w for w in result.warnings)
    edges = [{"n": 0, "via": ["p", "q"]}, {"n": 1}, {"n": 2, "via": ["p"]}, {"n": 3}]
    assert [e["n"] for e in graph_module._trim_column_edges(edges, 3)] == [1, 2, 3]


# -- validation ---------------------------------------------------------------------------------


def _mutations(graph: dict[str, Any]) -> list[dict[str, Any]]:
    """Every value in the graph replaced, removed, or joined by an unknown key."""
    out: list[dict[str, Any]] = []
    bad = (None, "", "nope", -1, 1.5, True, [], {}, "x" * 100_000)

    def walk(path: tuple[str | int, ...], value: Any) -> None:
        if path:
            for replacement in bad:
                clone = copy.deepcopy(graph)
                at: Any = clone
                for step in path[:-1]:
                    at = at[step]
                at[path[-1]] = replacement
                out.append(clone)
        if isinstance(value, dict):
            for key, item in value.items():
                clone = copy.deepcopy(graph)
                at = clone
                for step in path:
                    at = at[step]
                del at[key]
                out.append(clone)
                walk((*path, key), item)
            clone = copy.deepcopy(graph)
            at = clone
            for step in path:
                at = at[step]
            at["unknownKey"] = 1
            out.append(clone)
        elif isinstance(value, list) and value:
            walk((*path, 0), value[0])

    walk((), graph)
    return out


def test_fast_check_agrees_with_jsonschema() -> None:
    graph = _build(
        [
            ("m", "V", "CREATE VIEW dbo.m AS SELECT id, x FROM dbo.a WHERE x > 1"),
            ("p", "P", "CREATE PROC dbo.p @x int AS UPDATE dbo.dst SET x = @x WHERE id = 2"),
        ]
    ).graph
    fast, full = compile_schema(_schema()), Draft202012Validator(_schema())
    assert fast(graph)
    cases = _mutations(graph)
    assert len(cases) > 200
    for case in cases:
        assert fast(case) == full.is_valid(case)


def test_unknown_schema_keyword_is_never_skipped() -> None:
    with pytest.raises(UnsupportedSchemaError, match="oneOf"):
        compile_schema({"type": "string", "oneOf": []})


# -- writing ------------------------------------------------------------------------------------


def test_large_graph_is_written_one_record_per_line(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    result = _build([("m", "V", "CREATE VIEW dbo.m AS SELECT id AS ünï, x FROM dbo.a")])
    small, large = tmp_path / "small.json", tmp_path / "large.json"
    write_graph(result, small)
    monkeypatch.setattr(scan_module, "COMPACT_ABOVE", 0)
    write_graph(result, large)
    assert json.loads(small.read_bytes()) == json.loads(large.read_bytes()) == result.graph
    text = large.read_text(encoding="utf-8")
    assert sum(line.startswith('    {"id":') for line in text.splitlines()) >= 4
    assert large.stat().st_size < small.stat().st_size
    assert sorted(p.name for p in tmp_path.iterdir()) == ["large.json", "small.json"]


def test_failed_write_keeps_the_previous_file(tmp_path: Path) -> None:
    target = tmp_path / "lineage.json"
    target.write_text("previous")
    with pytest.raises(TypeError):
        write_graph(GraphResult({"nodes": [object()]}), target)
    assert target.read_text() == "previous"
    assert [p.name for p in tmp_path.iterdir()] == ["lineage.json"]


# -- PostgreSQL ---------------------------------------------------------------------------------


class InterfaceError(Exception):
    pass


class DatabaseError(Exception):
    pass


class _Cursor:
    def __init__(self, fail_on: str | None) -> None:
        self._fail_on = fail_on
        self._sql = ""

    def execute(self, sql: str, _params: object = ()) -> None:
        if self._fail_on and self._fail_on in sql:
            raise DatabaseError({"C": "57014", "M": "secret text"})
        self._sql = sql

    def fetchall(self) -> list[tuple[Any, ...]]:
        from noesis_lineage.catalog import pg_queries as q

        rows: dict[str, list[tuple[Any, ...]]] = {
            q.VERSION: [("PostgreSQL 16",)],
            q.DB_NAME: [("db",)],
            q.OBJECTS: [("public", "events", "U"), ("public", "v", "V")],
            q.COLUMNS: [("public", "events", "id", "int", False)],
            q.PARTITIONS: [
                ("public", "events_2026", "public", "events"),
                ("public", "events_2026_01", "public", "events_2026"),
            ],
            q.MODULES_ALL: [
                ("public", "v", "CREATE VIEW public.v AS SELECT * FROM events_2026_01")
            ],
            q.ROW_COUNTS: [
                ("public", "events", 0),
                ("public", "events_2026", 0),
                ("public", "events_2026_01", 7),
            ],
        }
        return rows.get(self._sql, [])


class _Conn:
    autocommit = False

    def __init__(self, fail_on: str | None = None) -> None:
        self._fail_on = fail_on

    def cursor(self) -> _Cursor:
        return _Cursor(self._fail_on)

    def close(self) -> None:
        pass


def _settings(sslmode: str) -> PgConnectionSettings:
    return PgConnectionSettings(host="h", database="db", user="u", password="p", sslmode=sslmode)


def test_partitions_are_part_of_their_table() -> None:
    source = PostgresCatalogSource(_settings("disable"), connect=lambda **_: _Conn())
    data = source.read(schemas=[], row_counts=True, max_objects=10)
    assert [(r.name, r.rows) for r in data.row_counts] == [("events", 7)]
    graph = build_graph(data, GraphOptions(dialect="postgres")).graph
    assert {n["name"] for n in graph["nodes"]} == {"events", "v"}
    assert _flows(graph) == {("events.id", "v.id")}


@pytest.mark.parametrize(
    ("sslmode", "message", "connects"),
    [
        ("prefer", "Server refuses SSL", True),
        ("require", "Server refuses SSL", False),
        ("prefer", "network error", False),
    ],
)
def test_plain_connection_only_when_prefer_and_server_has_no_tls(
    sslmode: str, message: str, connects: bool
) -> None:
    def connect(**kwargs: Any) -> _Conn:
        if kwargs["ssl_context"] is not None:
            raise InterfaceError(message)
        return _Conn()

    source = PostgresCatalogSource(_settings(sslmode), connect=connect)
    if connects:
        assert source.read(schemas=[], row_counts=False, max_objects=10).objects
    else:
        with pytest.raises(CatalogError, match="Could not connect"):
            source.read(schemas=[], row_counts=False, max_objects=10)


def test_slow_catalog_query_names_the_option_to_raise() -> None:
    source = PostgresCatalogSource(_settings("disable"), connect=lambda **_: _Conn("pg_attribute"))
    with pytest.raises(CatalogError, match="--timeout") as err:
        source.read(schemas=[], row_counts=False, max_objects=10)
    assert "secret" not in str(err.value)
    assert is_timeout(Exception("HYT00", "[HYT00] timeout"))
    assert not is_timeout(Exception("42000", "x"))
