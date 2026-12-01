"""Regression tests for the Phase 1 security and code review findings (parser, catalog, graph)."""

from __future__ import annotations

from typing import Any

import pytest

import noesis_lineage.parse.module as module
from conftest import scan_fixtures
from noesis_lineage.catalog import mssql, queries
from noesis_lineage.catalog.source import CatalogError, DependencyRow
from noesis_lineage.graph import GraphOptions, dependency_target
from noesis_lineage.parse.resolve import Resolver
from noesis_lineage.parse.splitter import split_batches, split_statements, tokenize
from noesis_lineage.validate import validate_graph
from test_units import FakeConn, FakeCursor, edges, node, scan_module


def kinds(sql: str) -> list[str]:
    return [s.kind for s in split_statements(tokenize(sql), sql)]


def issue_codes(graph: dict[str, Any], nid: str = "[dbo].[p]") -> list[str]:
    return [i["code"] for i in node(graph, nid).get("parseIssues", [])]


# -- B4: the tokenizer override must keep taking effect ---------------------------------------
def test_tokenizer_override_keeps_end_and_fetch_separate() -> None:
    toks = [(t.token_type.name, t.text) for t in tokenize("SELECT 1; END TRY; FETCH NEXT FROM c;")]
    assert ("END", "END") in toks
    assert ("VAR", "TRY") in toks
    assert ("FETCH", "FETCH") in toks
    assert not [t for t in toks if t[0] == "STRING"]  # no swallowed "command" strings
    assert kinds("SELECT 1; END TRY BEGIN CATCH SELECT 2; FETCH NEXT FROM c INTO @a; SELECT 3") == [
        "SELECT", "END", "BEGIN", "SELECT", "FETCH", "SELECT",
    ]  # fmt: skip


# -- B3: linked servers and invalid ids -------------------------------------------------------
def test_empty_database_part_uses_a_valid_placeholder() -> None:
    g = scan_module("SELECT * FROM srv..dbo.t; SELECT * FROM otherdb..tbl")
    validate_graph(g)
    ext = {n["id"] for n in g["nodes"] if n["type"] == "external"}
    assert ext == {"[srv].[(default)].[dbo].[t]", "[otherdb].[dbo].[tbl]"}
    assert node(g, "[dbo].[p]")["parseStatus"] == "ok"


def test_dependency_rows_with_a_server_but_no_database() -> None:
    resolver = Resolver([], [], "DB")
    row = DependencyRow("dbo", "p", "srv", None, "dbo", "t")
    assert dependency_target(resolver, row, "DB") == "[srv].[(default)].[dbo].[t]"


def test_unrepresentable_names_never_abort_a_scan() -> None:
    g = scan_module("SELECT * FROM srv.db..; SELECT * FROM dbo.t1")
    validate_graph(g)
    assert edges(g, "reads") == {("[dbo].[t1]", "[dbo].[p]")}
    assert node(g, "[dbo].[p]")["parseStatus"] in {"partial", "failed"}


def test_invalid_ids_are_dropped_with_an_issue() -> None:
    from noesis_lineage.graph import drop_invalid_ids

    analysis = module.ModuleAnalysis("[dbo].[p]")
    analysis.reads["[a].[]"] = set()
    analysis.reads["[a].[b]"] = set()
    analysis.calls.add("bad")
    drop_invalid_ids(analysis)
    assert list(analysis.reads) == ["[a].[b]"]
    assert analysis.calls == set()
    assert analysis.status == "partial"
    assert analysis.issues[0].code == "unresolved_reference"


# -- R1: MERGE ----------------------------------------------------------------------------------
MERGE_TWO_UPDATES = (
    "MERGE dbo.t2 AS tgt USING dbo.t1 AS src ON tgt.a = src.a "
    "WHEN MATCHED AND tgt.a > 1 THEN UPDATE SET tgt.a = 1 "
    "WHEN NOT MATCHED BY SOURCE THEN UPDATE SET tgt.a = 2 "
    "WHEN NOT MATCHED BY TARGET THEN INSERT (a) VALUES (src.a);"
)


def test_merge_with_several_update_clauses_is_one_statement() -> None:
    assert kinds(MERGE_TWO_UPDATES + " SELECT 1") == ["MERGE", "SELECT"]
    g = scan_module(MERGE_TWO_UPDATES)
    assert node(g, "[dbo].[p]")["parseStatus"] == "ok"
    assert edges(g, "writes") == {("[dbo].[p]", "[dbo].[t2]")}
    assert edges(g, "reads") == {("[dbo].[t1]", "[dbo].[p]")}


# -- R2: UPDATE STATISTICS ------------------------------------------------------------------------
def test_update_statistics_is_a_no_op_statement() -> None:
    sql = "SELECT 1 FROM dbo.t1 UPDATE STATISTICS dbo.t1 WITH FULLSCAN SELECT 2"
    assert kinds(sql) == ["SELECT", "UPDATE_STATISTICS", "SELECT"]
    g = scan_module("UPDATE STATISTICS dbo.t1 WITH FULLSCAN; SELECT * FROM dbo.t1;")
    assert node(g, "[dbo].[p]")["parseStatus"] == "ok"
    assert edges(g, "writes") == set()


# -- R3: xml methods ------------------------------------------------------------------------------------
def test_xml_methods_are_not_calls_or_external_nodes() -> None:
    g = scan_module(
        "SELECT x.doc.value('(a)[1]', 'int') AS v, q.n.query('.') AS w, x.doc.exist('/r') "
        "FROM dbo.t1 AS x CROSS APPLY x.doc.nodes('/r') AS q(n)"
    )
    validate_graph(g)
    assert not [n for n in g["nodes"] if n["type"] == "external"]
    assert edges(g, "calls") == set()
    assert node(g, "[dbo].[p]")["parseStatus"] == "ok"


# -- R4: write fallback ---------------------------------------------------------------------------------------
@pytest.mark.parametrize(
    "stmt",
    [
        "INSERT dbo.t2 WITH (TABLOCK) (a) SELECT a FROM dbo.t1",
        "INSERT INTO dbo.t2 WITH (TABLOCK) (a) SELECT a FROM dbo.t1",
    ],
)
def test_unparseable_insert_keeps_its_write_edge(stmt: str) -> None:
    g = scan_module(stmt)
    assert edges(g, "writes") == {("[dbo].[p]", "[dbo].[t2]")}
    assert node(g, "[dbo].[p]")["parseStatus"] == "partial"
    assert issue_codes(g) == ["parse_error"]


def test_delete_top_is_a_write() -> None:
    g = scan_module("DELETE TOP (5) FROM dbo.t2 WHERE a = 1")
    assert edges(g, "writes") == {("[dbo].[p]", "[dbo].[t2]")}
    assert edges(g, "reads") == set()  # TOP is not a table
    assert "unresolved_reference" not in issue_codes(g)


def test_fallback_target_extraction() -> None:
    cases = {
        ("UPDATE", "UPDATE TOP (10) PERCENT dbo.t2 SET"): ("dbo", "t2"),
        ("UPDATE", "UPDATE TOP 5 dbo.t2 SET"): ("dbo", "t2"),
        ("DELETE", "DELETE TOP (n) FROM dbo.t2"): ("dbo", "t2"),
        ("DELETE", "DELETE dbo.t2"): ("dbo", "t2"),
        ("INSERT", "INSERT INTO #tmp WITH (TABLOCK)"): ("#tmp",),
    }
    for (kind, sql), want in cases.items():
        assert module.fallback_write_target(kind, tokenize(sql)) == want, sql


# -- R5: catch-all ---------------------------------------------------------------------------------------------
def test_an_internal_error_fails_one_module_not_the_scan(monkeypatch: pytest.MonkeyPatch) -> None:
    def boom(*_args: object) -> None:
        raise RuntimeError("boom with some secret")

    monkeypatch.setattr(module, "_analyze", boom)
    g = scan_module("SELECT * FROM dbo.t1")
    n = node(g, "[dbo].[p]")
    assert n["parseStatus"] == "failed"
    assert n["parseIssues"][0]["code"] == "parse_error"
    assert "RuntimeError" in n["parseIssues"][0]["message"]
    assert "secret" not in n["parseIssues"][0]["message"]


# -- R6: truncation -----------------------------------------------------------------------------------------------
def test_truncation_cuts_at_a_line_break(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(module, "MAX_DEFINITION_CHARS", 75)
    body = "SELECT * FROM dbo.t1;\nSELECT * FROM dbo.t2;\nSELECT * FROM dbo.nope1;\nSELECT 1;"
    g = scan_module(body)
    assert "truncated" in issue_codes(g)
    assert node(g, "[dbo].[p]")["parseStatus"] == "partial"
    assert ("[dbo].[t1]", "[dbo].[p]") in edges(g, "reads")


def test_truncation_inside_a_string_retries_a_shorter_prefix(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    head = "SELECT * FROM dbo.t1;\nSELECT 'a\n"
    monkeypatch.setattr(
        module, "MAX_DEFINITION_CHARS", len("CREATE PROCEDURE dbo.p AS\n") + len(head) + 3
    )
    g = scan_module(head + "b\nc';\nSELECT 2;")
    assert "truncated" in issue_codes(g)
    assert node(g, "[dbo].[p]")["parseStatus"] == "partial"
    assert ("[dbo].[t1]", "[dbo].[p]") in edges(g, "reads")


# -- R7: INSERT ... EXEC into a temp table --------------------------------------------------------------------------
def test_insert_exec_records_the_proc_as_the_temp_source() -> None:
    g = scan_module("INSERT INTO #t EXEC dbo.child; SELECT * FROM #t;")
    assert node(g, "[dbo].[p]")["parseStatus"] == "ok"
    assert edges(g, "calls") == {("[dbo].[p]", "[dbo].[child]")}
    assert edges(g, "reads") == set()  # a procedure is not a table read


def test_insert_exec_without_a_known_proc_is_flagged() -> None:
    g = scan_module("INSERT INTO #t EXEC (@sql); SELECT * FROM #t;")
    assert "temp_table_unresolved" in issue_codes(g)
    assert node(g, "[dbo].[p]")["parseStatus"] == "partial"


def test_insert_exec_into_a_real_table_is_a_write_and_a_call() -> None:
    g = scan_module("INSERT INTO dbo.t2 EXEC dbo.child")
    assert edges(g, "writes") == {("[dbo].[p]", "[dbo].[t2]")}
    assert edges(g, "calls") == {("[dbo].[p]", "[dbo].[child]")}


# -- R8: driver errors ---------------------------------------------------------------------------------------------------------
class ExplodingCursor(FakeCursor):
    def execute(self, sql: str, *params: Any) -> None:
        if sql == queries.COLUMNS:
            raise RuntimeError("Login failed for user 'x' PWD=hunter2")
        super().execute(sql, *params)


def test_driver_errors_during_fetch_are_wrapped() -> None:
    log: list[tuple[str, tuple[Any, ...]]] = []
    source = mssql.MssqlCatalogSource(
        mssql.ConnectionSettings("srv", "DB", user="u", password="hunter2"),
        connect=lambda *_a, **_k: FakeConn(ExplodingCursor(log)),
    )
    with pytest.raises(CatalogError) as info:
        source.read(schemas=[], row_counts=False, max_objects=10)
    assert "RuntimeError" in str(info.value)
    assert "hunter2" not in str(info.value)
    assert "Login failed" not in str(info.value)


# -- N2: GO detection --------------------------------------------------------------------------------------------------------------
def test_go_inside_comments_and_strings_is_not_a_separator() -> None:
    script = "-- note /* not a block comment\nSELECT 1\nGO\nSELECT 'x /*\nGO\n*/'\nGO\nSELECT 3"
    batches = [b.text for b in split_batches(script)]
    assert len(batches) == 3
    assert "GO" in batches[1]  # the GO line inside the string stayed in its batch


def test_block_comment_hides_go() -> None:
    script = "SELECT 1\n/* start\nGO\nend */\nGO\nSELECT 2"
    assert len(split_batches(script)) == 2


# -- N3: parse summary ---------------------------------------------------------------------------------------------------------------
def test_parse_summary_ignores_modules_outside_the_schema_filter() -> None:
    graph = scan_fixtures(GraphOptions(schemas=("legacy",))).graph
    summary = graph["meta"]["parseSummary"]
    legacy_modules = [
        n
        for n in graph["nodes"]
        if n["schema"] == "legacy" and n["type"] in {"view", "procedure", "function"}
    ]
    assert sum(summary.values()) == len(legacy_modules)
    full = scan_fixtures().graph["meta"]["parseSummary"]
    assert sum(full.values()) == sum(summary.values()) + 2  # dbo.uspLogError / uspPrintError


def test_lower_case_delete_top_and_update_top_are_writes() -> None:
    g = scan_module("delete top (5) from dbo.t2 where a = 1")
    assert edges(g, "writes") == {("[dbo].[p]", "[dbo].[t2]")}
    assert edges(g, "reads") == set()
    assert "unresolved_reference" not in issue_codes(g)
    g2 = scan_module("update top (5) dbo.t2 set a = 1")
    assert edges(g2, "writes") == {("[dbo].[p]", "[dbo].[t2]")}


def test_node_id_check_rejects_a_trailing_newline() -> None:
    from noesis_lineage.parse.resolve import is_valid_node_id

    assert is_valid_node_id("[a].[b]")
    assert not is_valid_node_id("[a].[b]\n")
