"""Unit tests: splitter, resolver, module analysis edge cases, validator, mssql reader."""

from __future__ import annotations

import copy
from typing import Any

import pytest

from conftest import FIXED_NOW
from noesis_lineage.catalog import mssql, queries
from noesis_lineage.catalog.source import (
    CatalogData,
    CatalogError,
    ColumnRow,
    DependencyRow,
    ModuleRow,
    ObjectRow,
    SynonymRow,
    TooManyObjectsError,
)
from noesis_lineage.graph import GraphOptions, build_graph
from noesis_lineage.parse.resolve import Resolver, node_id, split_object_name
from noesis_lineage.parse.splitter import (
    parse_header,
    split_batches,
    split_statements,
    tokenize,
)
from noesis_lineage.validate import GraphValidationError, validate_graph


def kinds(sql: str) -> list[str]:
    toks = tokenize(sql)
    return [s.kind for s in split_statements(toks, sql)]


# -- splitter -------------------------------------------------------------------------------
def test_split_batches_ignores_go_in_comments() -> None:
    script = "SELECT 1\nGO\n/*\nGO\n*/\nSELECT 2\ngo 3\nSELECT 3"
    assert [b.text.strip().split()[-1] for b in split_batches(script)] == [
        "1",
        ["*/", "SELECT", "2"][-1],
        "3",
    ]


def test_header_handles_params_execute_as_and_inline_tvf() -> None:
    sql = "CREATE PROCEDURE a.p @x int = 5 WITH EXECUTE AS OWNER, RECOMPILE AS SELECT 1"
    toks = tokenize(sql)
    header = parse_header(toks)
    assert header.name == ("a", "p")
    assert toks[header.body_start].text == "SELECT"
    tvf = tokenize("CREATE FUNCTION a.f (@x int) RETURNS TABLE AS RETURN (SELECT 1 AS c)")
    h2 = parse_header(tvf)
    assert h2.returns_table and tvf[h2.body_start].text == "RETURN"


def test_end_try_without_semicolons_and_case_else() -> None:
    sql = (
        "BEGIN TRY DELETE FROM a.t END TRY BEGIN CATCH IF 1 = 1 ROLLBACK "
        "INSERT INTO a.l VALUES (1) END CATCH "
        "SELECT CASE WHEN 1=1 THEN 'a' ELSE 'b' END AS c FROM a.t"
    )
    assert kinds(sql) == [
        "BEGIN", "DELETE", "END", "BEGIN", "IF", "ROLLBACK", "INSERT", "END", "SELECT",
    ]  # fmt: skip


def test_insert_select_union_and_cte_stay_one_statement() -> None:
    sql = (
        "WITH c AS (SELECT 1 AS a) INSERT INTO a.t (a) SELECT a FROM c UNION ALL SELECT 2 "
        "SELECT * FROM a.t WITH (NOLOCK) OPTION (RECOMPILE)"
    )
    assert kinds(sql) == ["WITH", "SELECT"]


def test_object_names_with_brackets_and_dots() -> None:
    assert split_object_name("[dbo].[we]]ird.name]") == ("dbo", "we]ird.name")
    assert node_id("S", "a]b") == "[s].[a]]b]"


# -- helpers for module level tests -----------------------------------------------------------
def scan_module(
    body: str,
    *,
    objects: list[ObjectRow] | None = None,
    synonyms: list[SynonymRow] | None = None,
    deps: list[DependencyRow] | None = None,
    name: str = "p",
) -> dict[str, Any]:
    base = [
        ObjectRow("dbo", "t1", "U"),
        ObjectRow("dbo", "t2", "U"),
        ObjectRow("dbo", name, "P"),
        ObjectRow("dbo", "child", "P"),
    ]
    data = CatalogData(
        server_version="v",
        database_name="DB",
        objects=base + (objects or []),
        columns=[ColumnRow("dbo", "t1", "a", "int", False)],
        modules=[ModuleRow("dbo", name, f"CREATE PROCEDURE dbo.{name} AS\n{body}")],
        synonyms=synonyms or [],
        dependencies=deps or [],
    )
    result = build_graph(data, GraphOptions(), now=FIXED_NOW)
    validate_graph(result.graph)
    return result.graph


def node(graph: dict[str, Any], nid: str) -> dict[str, Any]:
    return next(n for n in graph["nodes"] if n["id"] == nid)


def edges(graph: dict[str, Any], kind: str) -> set[tuple[str, str]]:
    return {(e["from"], e["to"]) for e in graph["edges"] if e["kind"] == kind}


def test_synonym_resolves_to_base_table() -> None:
    g = scan_module(
        "SELECT * FROM dbo.syn",
        synonyms=[SynonymRow("dbo", "syn", "[dbo].[t1]")],
        objects=[ObjectRow("dbo", "syn", "SN")],
    )
    assert edges(g, "reads") == {("[dbo].[t1]", "[dbo].[p]")}
    assert node(g, "[dbo].[p]")["parseStatus"] == "ok"


def test_default_schema_is_dbo_and_names_are_case_insensitive() -> None:
    g = scan_module("SELECT * FROM T1; EXEC CHILD")
    assert edges(g, "reads") == {("[dbo].[t1]", "[dbo].[p]")}
    assert edges(g, "calls") == {("[dbo].[p]", "[dbo].[child]")}


def test_cross_database_names_become_external_nodes() -> None:
    g = scan_module(
        "SELECT * FROM other.sch.tbl; SELECT * FROM srv.other.sch.tbl2; SELECT * FROM DB.dbo.t1"
    )
    ext = {n["id"] for n in g["nodes"] if n["type"] == "external"}
    assert ext == {"[other].[sch].[tbl]", "[srv].[other].[sch].[tbl2]"}
    assert ("[dbo].[t1]", "[dbo].[p]") in edges(g, "reads")
    assert "parseStatus" not in node(g, "[other].[sch].[tbl]")


def test_unresolved_reference_is_partial_not_dropped() -> None:
    g = scan_module("SELECT * FROM dbo.t1; SELECT * FROM dbo.nope")
    n = node(g, "[dbo].[p]")
    assert n["parseStatus"] == "partial"
    assert [i["code"] for i in n["parseIssues"]] == ["unresolved_reference"]
    assert n["parseIssues"][0]["line"] == 2


def test_temp_table_fold_is_transitive_and_unknown_origin_is_partial() -> None:
    g = scan_module(
        "SELECT a INTO #x FROM dbo.t1; SELECT a INTO #y FROM #x; INSERT INTO dbo.t2 SELECT a FROM #y;"
    )
    assert edges(g, "reads") == {("[dbo].[t1]", "[dbo].[p]")}
    assert edges(g, "writes") == {("[dbo].[p]", "[dbo].[t2]")}
    g2 = scan_module("SELECT * FROM #never_written")
    n = node(g2, "[dbo].[p]")
    assert n["parseStatus"] == "partial"  # the statement parsed; its source is unknown
    assert n["parseIssues"][0]["code"] == "temp_table_unresolved"


def test_literal_dynamic_sql_is_parsed_and_dynamic_is_partial() -> None:
    g = scan_module(
        "EXEC('SELECT * FROM dbo.' + 't1'); EXEC sp_executesql N'UPDATE dbo.t2 SET a = 1'"
    )
    assert edges(g, "reads") == {("[dbo].[t1]", "[dbo].[p]")}
    assert edges(g, "writes") == {("[dbo].[p]", "[dbo].[t2]")}
    assert node(g, "[dbo].[p]")["parseStatus"] == "ok"
    g2 = scan_module("DECLARE @s nvarchar(max) = 'x'; EXEC (@s); SELECT * FROM dbo.t1")
    n = node(g2, "[dbo].[p]")
    assert n["parseStatus"] == "partial"
    assert n["parseIssues"][0]["code"] == "dynamic_sql"


def test_parse_failure_is_reported_never_dropped() -> None:
    g = scan_module("SELECT FROM WHERE ((")
    n = node(g, "[dbo].[p]")
    assert n["parseStatus"] == "failed"
    assert n["parseIssues"][0]["code"] == "parse_error"
    g2 = scan_module("SELECT * FROM dbo.t1; SELECT FROM WHERE ((")
    assert node(g2, "[dbo].[p]")["parseStatus"] == "partial"


def test_unknown_statement_and_system_calls() -> None:
    g = scan_module("EXEC sp_who2; EXEC sys.sp_help 'x'; FROBNICATE the widgets")
    n = node(g, "[dbo].[p]")
    assert [i["code"] for i in n["parseIssues"]] == ["unsupported_statement"]


def test_truncated_definition_is_flagged(monkeypatch: pytest.MonkeyPatch) -> None:
    import noesis_lineage.parse.module as module

    monkeypatch.setattr(module, "MAX_DEFINITION_CHARS", 60)
    g = scan_module("SELECT * FROM dbo.t1;\n" + "SELECT 1;" * 20)
    codes = [i["code"] for i in node(g, "[dbo].[p]")["parseIssues"]]
    assert "truncated" in codes
    assert node(g, "[dbo].[p]")["parseStatus"] == "partial"


def test_dependency_fallback_only_for_uncovered_rows() -> None:
    dep = DependencyRow("dbo", "p", None, None, "dbo", "t2")
    g = scan_module("SELECT * FROM dbo.t1; EXEC (@s)", deps=[dep])
    assert edges(g, "references") == {("[dbo].[p]", "[dbo].[t2]")}
    ref = next(e for e in g["edges"] if e["kind"] == "references")
    assert ref["source"] == "dependency"
    codes = [i["code"] for i in node(g, "[dbo].[p]")["parseIssues"]]
    assert codes == ["dynamic_sql", "dependency_fallback"]
    # ok modules never get fallback edges
    g_ok = scan_module("SELECT * FROM dbo.t1", deps=[dep])
    assert edges(g_ok, "references") == set()


def test_escaped_names_produce_valid_ids() -> None:
    odd = ObjectRow("dbo", "we]ird", "U")
    g = scan_module("SELECT * FROM dbo.[we]]ird]", objects=[odd])
    assert ("[dbo].[we]]ird]", "[dbo].[p]") in edges(g, "reads")


def test_resolver_hops_are_bounded() -> None:
    loop = [SynonymRow("dbo", "a", "dbo.b"), SynonymRow("dbo", "b", "dbo.a")]
    assert Resolver([], loop, "DB").resolve(["a"]) is None


# -- validator ------------------------------------------------------------------------------
def minimal_graph() -> dict[str, Any]:
    return scan_module("SELECT * FROM dbo.t1")


def test_validator_accepts_scan_output() -> None:
    validate_graph(minimal_graph())


@pytest.mark.parametrize(
    "mutate",
    [
        lambda g: g["nodes"].append(copy.deepcopy(g["nodes"][0])),  # duplicate id
        lambda g: g["edges"][0].update(id="reads:wrong"),  # edge id format
        lambda g: g["edges"][0].update(to="[dbo].[missing]", id="reads:x"),  # endpoint
        lambda g: g["rules"].append(
            {
                "nodeId": "[dbo].[nope]",
                "kind": "filter",
                "sql": "x",
                "tables": [],
                "columns": [],
                "statementIndex": 0,
            }
        ),
        lambda g: next(n for n in g["nodes"] if n["type"] == "table").update(
            parseStatus="ok"
        ),  # table with parseStatus
        lambda g: next(n for n in g["nodes"] if n["type"] == "procedure").pop("parseStatus"),
        lambda g: g.update(schemaVersion=2),
        lambda g: g["meta"].update(extra=1),  # strict objects
        lambda g: g["meta"].update(scannedAt="yesterday"),
    ],
)
def test_validator_rejects(mutate: Any) -> None:
    graph = minimal_graph()
    mutate(graph)
    with pytest.raises(GraphValidationError):
        validate_graph(graph)


# -- mssql reader -------------------------------------------------------------------------------
class FakeCursor:
    def __init__(self, log: list[tuple[str, tuple[Any, ...]]], object_rows: int = 1) -> None:
        self.log = log
        self.object_rows = object_rows
        self._rows: list[tuple[Any, ...]] = []

    def execute(self, sql: str, *params: Any) -> None:
        self.log.append((sql, params))
        if sql == queries.VERSION:
            self._rows = [("Microsoft SQL Server 2025",)]
        elif sql == queries.DB_NAME:
            self._rows = [("DB",)]
        elif sql == queries.OBJECTS:
            self._rows = [("dbo", f"t{i}", "U ") for i in range(self.object_rows)]
        elif sql == queries.COLUMNS:
            self._rows = [("dbo", "t0", "c", "nvarchar", 100, 0, 0, 1)]
        elif sql == queries.FOREIGN_KEYS:
            self._rows = [
                ("fk", "dbo", "t0", "dbo", "t0", "a", "ra"),
                ("fk", "dbo", "t0", "dbo", "t0", "b", "rb"),
            ]
        else:
            self._rows = []

    def fetchall(self) -> list[tuple[Any, ...]]:
        return self._rows


class FakeConn:
    def __init__(self, cursor: FakeCursor) -> None:
        self._cursor = cursor
        self.timeout = 0
        self.closed = False

    def cursor(self) -> FakeCursor:
        return self._cursor

    def close(self) -> None:
        self.closed = True


def test_mssql_reader_runs_only_constant_selects_with_bound_schemas() -> None:
    log: list[tuple[str, tuple[Any, ...]]] = []
    conns: list[FakeConn] = []
    captured: dict[str, Any] = {}

    def connect(conn_str: str, **kwargs: Any) -> FakeConn:
        captured["conn_str"] = conn_str
        captured["kwargs"] = kwargs
        conns.append(FakeConn(FakeCursor(log)))
        return conns[0]

    settings = mssql.ConnectionSettings(
        "srv", "DB", user="u", password="p;w}d", timeout=7, trust_server_certificate=True
    )
    source = mssql.MssqlCatalogSource(settings, connect=connect)
    data = source.read(schemas=["legacy", "x'; DROP TABLE y;--"], row_counts=True, max_objects=10)

    assert "ApplicationIntent=ReadOnly" in captured["conn_str"]
    assert "PWD={p;w}}d}" in captured["conn_str"]
    assert captured["kwargs"]["timeout"] == mssql.CONNECT_TIMEOUT_SECONDS
    assert conns[0].timeout == 7 and conns[0].closed
    statements = [sql for sql, _ in log]
    assert statements[0] == queries.SET_LOCK_TIMEOUT
    assert all(s.startswith(("SELECT", "SET LOCK_TIMEOUT")) for s in statements)
    assert all("DROP" not in s for s in statements)  # values never reach the SQL text
    module_sql, module_params = next((s, p) for s, p in log if "sql_modules" in s)
    assert module_sql.count("?") == 2 and module_params == ("legacy", "x'; DROP TABLE y;--")
    assert data.columns[0].data_type == "nvarchar(50)"
    assert data.foreign_keys[0].columns == ("a", "b")
    assert data.objects[0].type_code == "U"


def test_mssql_reader_enforces_max_objects_and_hides_connection_errors() -> None:
    log: list[tuple[str, tuple[Any, ...]]] = []
    source = mssql.MssqlCatalogSource(
        mssql.ConnectionSettings("srv", "DB", user="u", password="secret"),
        connect=lambda *_a, **_k: FakeConn(FakeCursor(log, object_rows=5)),
    )
    with pytest.raises(TooManyObjectsError):
        source.read(schemas=[], row_counts=False, max_objects=2)

    def boom(*_a: Any, **_k: Any) -> None:
        raise RuntimeError("PWD=secret leaked")

    failing = mssql.MssqlCatalogSource(
        mssql.ConnectionSettings("srv", "DB", user="u", password="secret"), connect=boom
    )
    with pytest.raises(CatalogError) as info:
        failing.read(schemas=[], row_counts=False, max_objects=2)
    assert "secret" not in str(info.value)


def test_connection_string_modes() -> None:
    win = mssql.build_connection_string(mssql.ConnectionSettings("s", "d", auth="windows"), "D")
    assert "Trusted_Connection=yes" in win and "PWD" not in win
    with pytest.raises(CatalogError):
        mssql.build_connection_string(mssql.ConnectionSettings("s", "d"), "D")
    assert mssql.choose_driver(["x", "ODBC Driver 17 for SQL Server"]).endswith("17 for SQL Server")
    with pytest.raises(CatalogError):
        mssql.choose_driver(["x"])
