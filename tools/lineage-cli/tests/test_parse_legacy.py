"""Parser acceptance tests (qa-engineer, task 1.9).

Layer 1: one parametrised case per fixture object against legacy_expected.yaml, checked on the
full scan graph (status, reads/writes/calls/references, edge provenance, issue codes, rules).
Layer 2: the >= 90% gate, on all objects and on the original 20 (encrypted stub excluded).
Layer 3: targeted cases (temp table, MERGE, dynamic SQL, synonym, escaping, encrypted) that go
beyond tests/test_units.py: rule extraction, edge provenance and fixture-level behaviour.
"""

from __future__ import annotations

import json
from typing import Any

import pytest
import yaml

from conftest import FIXED_NOW, FIXTURES
from noesis_lineage.catalog.source import (
    CatalogData,
    ColumnRow,
    DependencyRow,
    ModuleRow,
    ObjectRow,
    SynonymRow,
)
from noesis_lineage.graph import GraphOptions, build_graph
from noesis_lineage.parse.resolve import node_id
from noesis_lineage.validate import validate_graph

EXPECTED = yaml.safe_load((FIXTURES / "legacy_expected.yaml").read_text(encoding="utf-8"))
OBJECTS: list[dict[str, Any]] = EXPECTED["objects"]
SUMMARY: dict[str, Any] = EXPECTED["summary"]
EXPECTED_TYPE = {
    "view": "view",
    "procedure": "procedure",
    "scalar_function": "function",
    "table_function": "function",
}


def nid(dotted: str) -> str:
    return node_id(*dotted.split("."))


def ids(names: list[str]) -> set[str]:
    return {nid(n) for n in names}


def out_edges(graph: dict[str, Any], kind: str, module: str) -> list[dict[str, Any]]:
    return [e for e in graph["edges"] if e["kind"] == kind and e["from"] == module]


def in_edges(graph: dict[str, Any], kind: str, module: str) -> list[dict[str, Any]]:
    return [e for e in graph["edges"] if e["kind"] == kind and e["to"] == module]


def node_by_id(graph: dict[str, Any], node_ident: str) -> dict[str, Any]:
    return next(n for n in graph["nodes"] if n["id"] == node_ident)


# -- layer 1: one case per fixture object -----------------------------------------------------
@pytest.mark.parametrize("obj", OBJECTS, ids=[o["name"] for o in OBJECTS])
def test_fixture_object(obj: dict[str, Any], fixture_graph: dict[str, Any]) -> None:
    module = nid(obj["name"])
    node = node_by_id(fixture_graph, module)

    assert node["type"] == EXPECTED_TYPE[obj["type"]]
    assert node["parseStatus"] == obj["status"]

    reads = {e["from"] for e in in_edges(fixture_graph, "reads", module)}
    required, optional = ids(obj["reads"]), ids(obj.get("reads_optional", []))
    assert required <= reads, f"missing reads: {sorted(required - reads)}"
    assert reads <= required | optional, f"unexpected reads: {sorted(reads - required - optional)}"

    writes = {e["to"] for e in out_edges(fixture_graph, "writes", module)}
    assert writes == ids(obj["writes"])
    calls = {e["to"] for e in out_edges(fixture_graph, "calls", module)}
    assert calls == ids(obj["calls"])
    refs = {e["to"] for e in out_edges(fixture_graph, "references", module)}
    assert refs == ids(obj.get("references", []))

    # No temp table, table variable or CTE ever leaks into the graph around this object.
    for e in fixture_graph["edges"]:
        if module in (e["from"], e["to"]):
            assert "#" not in e["id"] and "@" not in e["id"]
    for cte in ("[legacy].[ord]", "[legacy].[lines]", "[dbo].[ord]", "[dbo].[lines]"):
        assert cte not in {e["from"] for e in in_edges(fixture_graph, "reads", module)}

    issues = node.get("parseIssues", [])
    codes = {i["code"] for i in issues}
    if obj["status"] == "ok":
        assert issues == []
    else:
        assert issues, "partial/failed objects must carry at least one issue"
    if "issue_codes" in obj:
        assert codes == set(obj["issue_codes"])
    if "reason_contains" in obj:
        assert "dynamic" in obj["reason_contains"].lower() and "dynamic_sql" in codes
    for issue in issues:
        assert 0 < len(issue["message"]) <= 500


@pytest.mark.parametrize("obj", OBJECTS, ids=[o["name"] for o in OBJECTS])
def test_fixture_edge_provenance(obj: dict[str, Any], fixture_graph: dict[str, Any]) -> None:
    """Parsed edges come from the parser; fallback edges only from sys.sql_expression_dependencies."""
    module = nid(obj["name"])
    for e in fixture_graph["edges"]:
        if e["from"] != module and not (e["kind"] == "reads" and e["to"] == module):
            continue
        expected_source = "dependency" if e["kind"] == "references" else "parsed"
        assert e["source"] == expected_source, e["id"]
    if obj.get("encrypted"):
        assert {e["source"] for e in out_edges(fixture_graph, "references", module)} == {
            "dependency"
        }


def test_yaml_covers_every_legacy_module(fixture_graph: dict[str, Any]) -> None:
    modules = {
        n["id"]
        for n in fixture_graph["nodes"]
        if n["schema"] == "legacy" and n["type"] in ("view", "procedure", "function")
    }
    assert modules == {nid(o["name"]) for o in OBJECTS}, "fixture and yaml drifted apart"


# -- layer 2: the gate ------------------------------------------------------------------------
def _statuses(graph: dict[str, Any], *, exclude_encrypted: bool) -> list[str]:
    out = []
    for n in graph["nodes"]:
        if n["schema"] != "legacy" or "parseStatus" not in n:
            continue
        encrypted = any(i["code"] == "encrypted" for i in n.get("parseIssues", []))
        if encrypted and exclude_encrypted:
            continue
        out.append(n["parseStatus"])
    return out


def test_gate_holds_with_encrypted_stub_excluded(fixture_graph: dict[str, Any]) -> None:
    assert "encrypted" in SUMMARY["gate_denominator_excludes"]
    statuses = _statuses(fixture_graph, exclude_encrypted=True)
    assert len(statuses) == SUMMARY["total_objects"] - 1
    assert statuses.count("ok") / len(statuses) >= SUMMARY["gate_threshold"]
    assert statuses.count("ok") >= 18  # spec section 9: >= 18/20


def test_gate_holds_on_the_original_20_objects(fixture_graph: dict[str, Any]) -> None:
    """The first 20 yaml objects (everything before the encrypted stub) keep the 18/20 gate."""
    stub_at = next(i for i, o in enumerate(OBJECTS) if o.get("encrypted"))
    original = OBJECTS[:stub_at]
    assert len(original) == 20
    got = [node_by_id(fixture_graph, nid(o["name"]))["parseStatus"] for o in original]
    assert got.count("ok") >= 18
    assert got.count("ok") / len(got) >= SUMMARY["gate_threshold"]
    for o in original:
        n = node_by_id(fixture_graph, nid(o["name"]))
        if n["parseStatus"] != "ok":
            assert n["parseIssues"]


def test_gate_holds_on_every_parseable_object(fixture_graph: dict[str, Any]) -> None:
    """Every yaml object except the encrypted stub (22 since the MERGE and linked-server cases)."""
    original = [o for o in OBJECTS if not o.get("encrypted")]
    assert len(original) == SUMMARY["total_objects"] - 1
    got = [node_by_id(fixture_graph, nid(o["name"]))["parseStatus"] for o in original]
    assert got.count("ok") / len(got) >= SUMMARY["gate_threshold"]
    for o in original:
        n = node_by_id(fixture_graph, nid(o["name"]))
        if n["parseStatus"] != "ok":
            assert n["parseIssues"]
    expected_ok = sum(1 for o in original if o["status"] == "ok")
    assert expected_ok == got.count("ok")


def test_summary_counts_match_golden_meta(fixture_graph: dict[str, Any]) -> None:
    statuses = _statuses(fixture_graph, exclude_encrypted=False)
    assert (statuses.count("ok"), statuses.count("partial"), statuses.count("failed")) == (
        SUMMARY["ok"],
        SUMMARY["partial"],
        SUMMARY["failed"],
    )


# -- layer 3: targeted behaviours (fixture level) ---------------------------------------------
def test_temp_table_and_table_variable_fold_to_real_sources(fixture_graph: dict[str, Any]) -> None:
    tmp = nid("legacy.usp_tmp_tbl_rpt")
    assert {e["from"] for e in in_edges(fixture_graph, "reads", tmp)} == ids(
        ["Sales.SalesOrderDetail", "Production.Product"]
    )
    assert out_edges(fixture_graph, "writes", tmp) == []
    tvar = nid("legacy.usp_tvar_emp")
    assert len(in_edges(fixture_graph, "reads", tvar)) == 4
    snap = nid("legacy.usp_sel_into_snap")  # SELECT INTO #p then INSERT ... SELECT FROM #p
    assert {e["to"] for e in out_edges(fixture_graph, "writes", snap)} == ids(
        ["legacy.tbl_prod_snap", "legacy.tmp_ord_dump"]
    )
    assert not [n for n in fixture_graph["nodes"] if "#" in n["id"] or "@" in n["id"]]


def test_merge_target_is_write_only_and_using_is_read(fixture_graph: dict[str, Any]) -> None:
    mrg = nid("legacy.usp_mrg_cust_agg")
    target = nid("legacy.tbl_cust_agg")
    assert {e["to"] for e in out_edges(fixture_graph, "writes", mrg)} == {target}
    assert target not in {e["from"] for e in in_edges(fixture_graph, "reads", mrg)}
    assert {e["from"] for e in in_edges(fixture_graph, "reads", mrg)} == {
        nid("Sales.SalesOrderHeader")
    }
    rules = [r for r in fixture_graph["rules"] if r["nodeId"] == mrg]
    assert any(r["kind"] == "join" for r in rules), "MERGE ... ON must yield a join rule"
    assert any(r["kind"] == "aggregation" for r in rules), "derived-table GROUP BY"
    for r in rules:
        assert r["sql"] and len(r["sql"]) <= 2000


def test_dynamic_sql_objects_are_partial_and_report_static_reads(
    fixture_graph: dict[str, Any],
) -> None:
    for name, static_read in (
        ("legacy.usp_dyn_rpt_by_tbl", "Sales.SalesTerritory"),
        ("legacy.usp_dyn_ord_srch", "Person.Person"),
    ):
        n = node_by_id(fixture_graph, nid(name))
        assert n["parseStatus"] == "partial"
        assert "dynamic_sql" in {i["code"] for i in n["parseIssues"]}
        assert nid(static_read) in {e["from"] for e in in_edges(fixture_graph, "reads", nid(name))}
    # sp_executesql is a system procedure, never a calls edge
    assert not [e for e in fixture_graph["edges"] if "sp_executesql" in e["id"].lower()]


def test_function_use_is_a_call_and_views_are_reads(fixture_graph: dict[str, Any]) -> None:
    comm = nid("legacy.usp_sp_comm_calc")
    assert {e["to"] for e in out_edges(fixture_graph, "calls", comm)} == ids(
        ["legacy.fn_sp_ord_tvf", "legacy.fn_ord_net"]
    )
    hi = nid("legacy.vw_cst_ttl_hi")
    assert {e["from"] for e in in_edges(fixture_graph, "reads", hi)} == {nid("legacy.vw_cst_ttl")}
    assert out_edges(fixture_graph, "calls", hi) == []


def test_filter_rules_capture_business_literals(fixture_graph: dict[str, Any]) -> None:
    rules = [r for r in fixture_graph["rules"] if r["nodeId"] == nid("legacy.vw_cst_ttl")]
    assert any(r["kind"] == "filter" for r in rules)
    assert any("5" in r["sql"] for r in rules if r["kind"] == "filter"), "status = 5 filter kept"


def test_nested_exec_calls_form_a_chain(fixture_graph: dict[str, Any]) -> None:
    batch = nid("legacy.sp_x_nightly_batch")
    all_calls = {e["to"] for e in out_edges(fixture_graph, "calls", batch)}
    assert nid("legacy.usp_cust_agg_all") in all_calls
    assert nid("dbo.uspLogError") in all_calls  # cross-schema call, in a CATCH block
    assert node_by_id(fixture_graph, nid("dbo.uspLogError"))["type"] == "procedure"


# -- layer 3: targeted behaviours (inline catalogs) -------------------------------------------
def scan(
    body: str | None,
    *,
    objects: list[ObjectRow] | None = None,
    synonyms: list[SynonymRow] | None = None,
    deps: list[DependencyRow] | None = None,
    name: str = "p",
) -> dict[str, Any]:
    base = [
        ObjectRow("dbo", "t1", "U"),
        ObjectRow("dbo", "t2", "U"),
        ObjectRow("dbo", "t3", "U"),
        ObjectRow("dbo", name, "P"),
    ]
    definition = None if body is None else f"CREATE PROCEDURE dbo.{name} AS\n{body}"
    data = CatalogData(
        server_version="v",
        database_name="DB",
        objects=base + (objects or []),
        columns=[ColumnRow("dbo", "t1", "a", "int", False)],
        modules=[ModuleRow("dbo", name, definition)],
        synonyms=synonyms or [],
        dependencies=deps or [],
    )
    graph = build_graph(data, GraphOptions(), now=FIXED_NOW).graph
    validate_graph(graph)
    return graph


def pairs(graph: dict[str, Any], kind: str) -> set[tuple[str, str]]:
    return {(e["from"], e["to"]) for e in graph["edges"] if e["kind"] == kind}


def test_merge_using_subquery_and_join_rule() -> None:
    g = scan(
        "MERGE dbo.t1 AS tgt USING (SELECT a, COUNT(*) AS c FROM dbo.t2 GROUP BY a) AS src "
        "ON tgt.a = src.a WHEN MATCHED THEN UPDATE SET a = src.c "
        "WHEN NOT MATCHED BY TARGET THEN INSERT (a) VALUES (src.a) "
        "WHEN NOT MATCHED BY SOURCE THEN DELETE;"
    )
    assert pairs(g, "writes") == {("[dbo].[p]", "[dbo].[t1]")}
    assert pairs(g, "reads") == {("[dbo].[t2]", "[dbo].[p]")}
    assert node_by_id(g, "[dbo].[p]")["parseStatus"] == "ok"
    kinds = {r["kind"] for r in g["rules"]}
    assert {"join", "aggregation"} <= kinds


def test_merge_using_a_table_directly() -> None:
    g = scan(
        "MERGE INTO dbo.t1 AS tgt USING dbo.t2 AS s ON tgt.a = s.a "
        "WHEN MATCHED THEN DELETE WHEN NOT MATCHED THEN INSERT (a) VALUES (s.a);"
    )
    assert pairs(g, "writes") == {("[dbo].[p]", "[dbo].[t1]")}
    assert pairs(g, "reads") == {("[dbo].[t2]", "[dbo].[p]")}


def test_temp_table_dropped_and_recreated_still_folds() -> None:
    g = scan(
        "CREATE TABLE #w (a int); INSERT INTO #w SELECT a FROM dbo.t1; "
        "DROP TABLE #w; SELECT a INTO #w FROM dbo.t2; INSERT INTO dbo.t3 SELECT a FROM #w;"
    )
    assert ("[dbo].[t2]", "[dbo].[p]") in pairs(g, "reads")
    assert ("[dbo].[p]", "[dbo].[t3]") in pairs(g, "writes")
    assert not [n for n in g["nodes"] if "#" in n["id"]]


def test_table_variable_fold() -> None:
    g = scan(
        "DECLARE @v TABLE (a int); INSERT INTO @v SELECT a FROM dbo.t1; "
        "INSERT INTO dbo.t2 SELECT a FROM @v;"
    )
    assert pairs(g, "reads") == {("[dbo].[t1]", "[dbo].[p]")}
    assert pairs(g, "writes") == {("[dbo].[p]", "[dbo].[t2]")}
    assert not [n for n in g["nodes"] if "@" in n["id"]]


def test_dynamic_sql_literal_is_followed_but_concatenation_is_not() -> None:
    g = scan("EXEC (N'SELECT a FROM dbo.t1 WHERE a = 1');")
    assert pairs(g, "reads") == {("[dbo].[t1]", "[dbo].[p]")}
    assert node_by_id(g, "[dbo].[p]")["parseStatus"] == "ok"
    g2 = scan("DECLARE @n sysname = 't2'; EXEC ('SELECT * FROM dbo.' + @n); SELECT * FROM dbo.t1")
    n = node_by_id(g2, "[dbo].[p]")
    assert n["parseStatus"] == "partial"
    assert "dynamic_sql" in {i["code"] for i in n["parseIssues"]}
    assert ("[dbo].[t1]", "[dbo].[p]") in pairs(g2, "reads")


def test_synonym_chain_and_cross_database_synonym() -> None:
    g = scan(
        "SELECT * FROM dbo.s1",
        synonyms=[SynonymRow("dbo", "s1", "[dbo].[s2]"), SynonymRow("dbo", "s2", "dbo.t2")],
        objects=[ObjectRow("dbo", "s1", "SN"), ObjectRow("dbo", "s2", "SN")],
    )
    assert pairs(g, "reads") == {("[dbo].[t2]", "[dbo].[p]")}
    assert not [n for n in g["nodes"] if n["id"] in ("[dbo].[s1]", "[dbo].[s2]")]
    g2 = scan(
        "SELECT * FROM dbo.far",
        synonyms=[SynonymRow("dbo", "far", "[otherdb].[dbo].[remote]")],
        objects=[ObjectRow("dbo", "far", "SN")],
    )
    assert ("[otherdb].[dbo].[remote]", "[dbo].[p]") in pairs(g2, "reads")
    assert node_by_id(g2, "[otherdb].[dbo].[remote]")["type"] == "external"


def test_escaping_in_ids_edges_and_rules() -> None:
    weird = ObjectRow("dbo", "a]b.c", "U")
    g = scan("SELECT x FROM dbo.[a]]b.c] WHERE x = 1", objects=[weird])
    assert ("[dbo].[a]]b.c]", "[dbo].[p]") in pairs(g, "reads")
    assert "reads:[dbo].[a]]b.c]->[dbo].[p]" in {e["id"] for e in g["edges"]}


def test_script_tag_in_object_name_survives_as_data() -> None:
    evil = ObjectRow("dbo", "</script><b>&", "U")
    g = scan("SELECT 1 FROM dbo.[</script><b>&]", objects=[evil])
    assert ("[dbo].[</script><b>&]", "[dbo].[p]") in pairs(g, "reads")
    # the graph is plain data; rendering escapes it (tested in the render tests)
    assert json.loads(json.dumps(g)) == g


def test_encrypted_module_fails_and_uses_dependency_fallback_only() -> None:
    deps = [
        DependencyRow("dbo", "p", None, None, "dbo", "t1"),
        DependencyRow("dbo", "p", None, None, "dbo", "t2"),
        DependencyRow("dbo", "p", None, None, "dbo", "p"),  # self reference is ignored or kept
    ]
    g = scan(None, deps=deps)
    n = node_by_id(g, "[dbo].[p]")
    assert n["parseStatus"] == "failed"
    codes = [i["code"] for i in n["parseIssues"]]
    assert "encrypted" in codes and "dependency_fallback" in codes
    refs = [e for e in g["edges"] if e["kind"] == "references"]
    assert {e["to"] for e in refs} >= {"[dbo].[t1]", "[dbo].[t2]"}
    assert {e["source"] for e in refs} == {"dependency"}
    assert [e for e in g["edges"] if e["kind"] in ("reads", "writes", "calls")] == []
    assert g["rules"] == []


def test_encrypted_module_without_dependencies_still_fails_cleanly() -> None:
    g = scan(None)
    n = node_by_id(g, "[dbo].[p]")
    assert n["parseStatus"] == "failed"
    assert [i["code"] for i in n["parseIssues"]] == ["encrypted"]
    assert g["meta"]["parseSummary"]["failed"] == 1
