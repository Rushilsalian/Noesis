"""diff, merge and unused: shared parity fixtures, exit codes, schemas and the offline guard."""

from __future__ import annotations

import copy
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest
from jsonschema import Draft202012Validator
from typer.testing import CliRunner

from conftest import FIXTURES
from noesis_lineage.analysis import load_graph
from noesis_lineage.cli import app
from noesis_lineage.diff import MAX_DEPENDENTS, diff_graphs
from noesis_lineage.merge import merge_graphs
from noesis_lineage.unused import NOTICE, find_unused
from noesis_lineage.validate import validate_graph

SCHEMA_DIR = Path(__file__).parent.parent / "src" / "noesis_lineage" / "schema"
runner = CliRunner()


def cases(kind: str) -> list[dict[str, Any]]:
    data = json.loads((FIXTURES / kind / "cases.json").read_text(encoding="utf-8"))
    out: list[dict[str, Any]] = data["cases"]
    return out


def schema_errors(name: str, doc: Any) -> list[str]:
    schema = json.loads((SCHEMA_DIR / name).read_text(encoding="utf-8"))
    return [e.message for e in Draft202012Validator(schema).iter_errors(doc)]


def expected_text(kind: str, name: str) -> str:
    return (FIXTURES / kind / name).read_bytes().decode("utf-8")


def run(*args: str | Path) -> Any:
    return runner.invoke(app, [str(a) for a in args])


# --------------------------------------------------------------------------- diff


@pytest.mark.parametrize("case", cases("diff"), ids=lambda c: c["name"])
def test_diff_fixture_output_and_exit_codes(case: dict[str, Any]) -> None:
    a, b = FIXTURES / "diff" / case["a"], FIXTURES / "diff" / case["b"]
    result = run("diff", a, b, "--json")
    assert result.exit_code == 0
    assert result.stdout == expected_text("diff", case["expected"])
    assert schema_errors("lineage-diff.v1.schema.json", json.loads(result.stdout)) == []
    if "stderrContains" in case:
        assert case["stderrContains"] in result.stderr
    for r in case["runs"]:
        flags = [x for mode in r["failOn"] for x in ("--fail-on", mode)]
        got = run("diff", a, b, "--json", *flags)
        assert got.exit_code == r["exitCode"], (case["name"], r["failOn"])


def test_diff_basic_contents() -> None:
    d = json.loads(expected_text("diff", "basic/expected.json"))
    assert {f["code"] for f in d["findings"]} == {
        "removed_with_dependents",
        "new_parse_failure",
        "new_unresolved_reference",
    }
    by_id = {c["id"]: c["fields"] for c in d["nodes"]["changed"]}
    assert by_id["[dbo].[usp_report]"] == ["parameters"]
    assert by_id["[dbo].[usp_audit]"] == ["parseStatus", "sql"]
    assert by_id["[dbo].[ref_data]"] == ["type", "parseStatus"]
    assert d["summary"]["findings"] == len(d["findings"])


def test_diff_is_byte_stable_and_order_independent() -> None:
    a = load_graph(FIXTURES / "diff" / "basic" / "a.json")
    b = load_graph(FIXTURES / "diff" / "basic" / "b.json")
    first = json.dumps(diff_graphs(a, b))
    shuffled_a, shuffled_b = copy.deepcopy(a), copy.deepcopy(b)
    for g in (shuffled_a, shuffled_b):
        g["nodes"].reverse()
        g["edges"].reverse()
        g["columnEdges"].reverse()
        g["rules"].reverse()
    assert json.dumps(diff_graphs(shuffled_a, shuffled_b)) == first


def test_diff_human_output_is_a_summary_plus_groups() -> None:
    base = FIXTURES / "diff" / "basic"
    result = run("diff", base / "a.json", base / "b.json")
    assert result.exit_code == 0
    assert result.stdout.startswith("Nodes: +2 -3 ~5")
    for heading in ("Findings (5)", "Removed nodes (3)", "Added nodes (2)", "Changed nodes (5)"):
        assert heading in result.stdout
    same = FIXTURES / "diff" / "identical"
    assert "No differences." in run("diff", same / "a.json", same / "b.json").stdout


def test_diff_fail_on_reports_what_matched() -> None:
    base = FIXTURES / "diff" / "removed_only"
    result = run(
        "diff", base / "a.json", base / "b.json", "--fail-on", "any", "--fail-on", "removed"
    )
    assert result.exit_code == 1
    assert "--fail-on matched: any, removed" in result.stderr


def test_diff_caps_dependents_at_fifty() -> None:
    a = load_graph(FIXTURES / "diff" / "identical" / "a.json")
    b = copy.deepcopy(a)
    readers = [
        {
            "id": f"[dbo].[p{i:03}]",
            "type": "procedure",
            "schema": "dbo",
            "name": f"p{i:03}",
            "parseStatus": "ok",
        }
        for i in range(MAX_DEPENDENTS + 10)
    ]
    a["nodes"] += readers
    b["nodes"] += copy.deepcopy(readers)
    a["edges"] += [
        {
            "id": f"reads:[dbo].[t1]->{r['id']}",
            "from": "[dbo].[t1]",
            "to": r["id"],
            "kind": "reads",
            "source": "parsed",
        }
        for r in readers
    ]
    b["nodes"] = [n for n in b["nodes"] if n["id"] != "[dbo].[t1]"]
    result = diff_graphs(a, b)
    (finding,) = result["findings"]
    assert finding["id"] == "[dbo].[t1]"
    assert len(finding["dependents"]) == MAX_DEPENDENTS
    assert finding["dependents"] == sorted(finding["dependents"])


def test_diff_updated_dependent_is_not_flagged() -> None:
    a = load_graph(FIXTURES / "diff" / "basic" / "a.json")
    b = copy.deepcopy(a)
    b["nodes"] = [n for n in b["nodes"] if n["id"] != "[dbo].[legacy_codes]"]
    b["edges"] = [e for e in b["edges"] if "legacy_codes" not in e["id"]]
    for g, text in ((a, "SELECT 1 FROM dbo.legacy_codes"), (b, "SELECT 1")):
        for n in g["nodes"]:
            if n["id"] == "[dbo].[usp_report]":
                n["sql"] = text
    assert not [f for f in diff_graphs(a, b)["findings"] if f["id"] == "[dbo].[legacy_codes]"]


def test_diff_removed_column_findings() -> None:
    d = json.loads(expected_text("diff", "basic/expected.json"))
    col = [f for f in d["findings"] if "column" in f]
    assert col == [
        {
            "code": "removed_with_dependents",
            "id": "[dbo].[customers]",
            "column": "email",
            "dependents": ["[dbo].[v_orders]"],
        }
    ]
    assert not [f for f in d["findings"] if f["id"] == "[dbo].[customers]" and "column" not in f]
    assert schema_errors("lineage-diff.v1.schema.json", d) == []
    # A removed column nobody references yields no finding.
    a = load_graph(FIXTURES / "diff" / "basic" / "a.json")
    b = copy.deepcopy(a)
    for g in (a, b):
        for n in g["nodes"]:
            if n["id"] == "[dbo].[orders]":
                n["columns"].append({"name": "note", "dataType": "varchar", "nullable": True})
    for n in b["nodes"]:
        if n["id"] == "[dbo].[orders]":
            n["columns"] = [c for c in n["columns"] if c["name"] != "note"]
    assert diff_graphs(a, b)["findings"] == []
    human = run("diff", FIXTURES / "diff/basic/a.json", FIXTURES / "diff/basic/b.json").stdout
    assert "removed_with_dependents: [dbo].[customers].email" in human


def test_diff_mixed_dialects_warn_and_continue() -> None:
    base = FIXTURES / "diff" / "dialects"
    result = run("diff", base / "a.json", base / "b.json", "--json")
    assert result.exit_code == 0
    assert "different dialects (tsql vs postgres)" in result.stderr


def test_diff_invalid_input_exits_2(tmp_path: Path) -> None:
    good = FIXTURES / "diff" / "identical" / "a.json"
    bad_json = tmp_path / "bad.json"
    bad_json.write_text("{nope", encoding="utf-8")
    bad_graph = tmp_path / "graph.json"
    bad_graph.write_text('{"schemaVersion": 1}', encoding="utf-8")
    for other in (tmp_path / "missing.json", bad_json, bad_graph):
        for args in ((good, other), (other, good)):
            result = run("diff", *args, "--fail-on", "any")
            assert result.exit_code == 2
            assert result.stderr.startswith("error:")
    assert run("diff", good, good, "--fail-on", "bogus").exit_code == 2


# -------------------------------------------------------------------------- merge


def merge_inputs(case: dict[str, Any]) -> list[tuple[dict[str, Any], str]]:
    return [(load_graph(FIXTURES / "merge" / i["file"]), i["alias"]) for i in case["inputs"]]


def merge_args(case: dict[str, Any]) -> list[str]:
    out: list[str] = []
    for i in case["inputs"]:
        out += ["-i", str(FIXTURES / "merge" / i["file"]), "--as", i["alias"]]
    return out


@pytest.mark.parametrize(
    "case", [c for c in cases("merge") if "expected" in c], ids=lambda c: c["name"]
)
def test_merge_fixture_output(case: dict[str, Any], tmp_path: Path) -> None:
    out = tmp_path / "merged.json"
    result = run("merge", *merge_args(case), "-o", out)
    assert result.exit_code == 0, result.stderr
    assert out.read_bytes().decode("utf-8") == expected_text("merge", case["expected"])
    validate_graph(json.loads(out.read_text(encoding="utf-8")))


@pytest.mark.parametrize(
    "case", [c for c in cases("merge") if "error" in c], ids=lambda c: c["name"]
)
def test_merge_fixture_errors(case: dict[str, Any], tmp_path: Path) -> None:
    out = tmp_path / "merged.json"
    result = run("merge", *merge_args(case), "-o", out)
    assert result.exit_code == case["exitCode"]
    assert case["error"] in result.stderr
    assert not out.exists()


def test_merge_stub_resolution_and_aliases() -> None:
    case = next(c for c in cases("merge") if c["name"] == "stubs")
    merged = merge_graphs(merge_inputs(case))
    nodes = {n["id"]: n for n in merged["nodes"]}
    # 3-part and 4-part stubs were replaced by the real nodes and their edges re-pointed.
    assert nodes["[crmdb].[dbo].[customers]"]["type"] == "table"
    assert nodes["[srv2].[crm].[dbo].[accounts]"]["type"] == "table"
    edge_ids = {e["id"] for e in merged["edges"]}
    assert "reads:[crmdb].[dbo].[customers]->[salesdb].[dbo].[usp_sync]" in edge_ids
    assert "reads:[srv2].[crm].[dbo].[accounts]->[salesdb].[dbo].[usp_sync]" in edge_ids
    assert any(
        ce["fromNode"] == "[crmdb].[dbo].[customers]" and ce["toNode"] == "[salesdb].[dbo].[orders]"
        for ce in merged["columnEdges"]
    )
    rule = next(r for r in merged["rules"] if r["nodeId"] == "[salesdb].[dbo].[usp_sync]")
    assert rule["tables"] == ["[crmdb].[dbo].[customers]", "[srv2].[crm].[dbo].[accounts]"]
    # Unresolved stubs stay external; the duplicate [otherdb] stub from two inputs is kept once.
    external = sorted(i for i, n in nodes.items() if n["type"] == "external")
    assert external == ["[crmdb].[dbo].[nothing]", "[otherdb].[dbo].[ghost]"]
    # server / database come from the alias text.
    assert (
        nodes["[srv2].[crm].[dbo].[usp_x]"]["server"],
        nodes["[srv2].[crm].[dbo].[usp_x]"]["database"],
    ) == ("srv2", "crm")
    assert nodes["[salesdb].[dbo].[orders]"]["database"] == "salesdb"
    assert "server" not in nodes["[salesdb].[dbo].[orders]"]
    assert not [n for n in merged["nodes"] if n["type"] != "external" and "database" not in n]


def test_merge_meta() -> None:
    import hashlib

    case = next(c for c in cases("merge") if c["name"] == "stubs")
    inputs = merge_inputs(case)
    meta = merge_graphs(inputs)["meta"]
    hashes = sorted(g["meta"]["databaseHash"] for g, _ in inputs)
    assert meta["databaseHash"] == hashlib.sha256("\n".join(hashes).encode()).hexdigest()
    assert meta["inputKind"] == "merge"
    assert [s["alias"] for s in meta["sources"]] == ["salesdb", "crmdb", "srv2.crm"]
    assert meta["objectCounts"]["tables"] == sum(
        g["meta"]["objectCounts"]["tables"] for g, _ in inputs
    )
    assert meta["scannedAt"] == "2026-12-02T08:30:00+00:00"
    assert "dialect" not in meta  # inputs mix tsql and postgres


def test_merge_is_independent_of_input_order_except_sources() -> None:
    case = next(c for c in cases("merge") if c["name"] == "stubs")
    inputs = merge_inputs(case)
    one = merge_graphs(inputs)
    two = merge_graphs(list(reversed(inputs)))
    assert one["nodes"] == two["nodes"]
    assert one["edges"] == two["edges"]
    assert one["meta"]["databaseHash"] == two["meta"]["databaseHash"]


def test_merge_requires_matching_as(tmp_path: Path) -> None:
    sales, crm = FIXTURES / "merge" / "sales.json", FIXTURES / "merge" / "crm.json"
    out = tmp_path / "m.json"
    assert run("merge", "-i", sales, "-i", crm, "--as", "a", "-o", out).exit_code == 2
    assert run("merge", "-i", sales, "-o", out).exit_code == 2
    assert run("merge", "-o", out).exit_code == 2
    assert run("merge", "-i", sales, "--as", "", "-o", out).exit_code == 2
    assert not out.exists()


def test_merge_rejects_already_merged_input() -> None:
    merged = load_graph(FIXTURES / "merge" / "stubs.expected.json")
    sales = load_graph(FIXTURES / "merge" / "sales.json")
    from noesis_lineage.analysis import AnalysisInputError

    with pytest.raises(AnalysisInputError, match="at most 4"):
        merge_graphs([(merged, "x.y"), (sales, "z")])


# -------------------------------------------------------------------------- unused


def unused_args(case: dict[str, Any]) -> list[str]:
    root = FIXTURES / "unused"
    args = ["unused", "-i", str(root / case["input"]), "--json"]
    for schema in case.get("excludeSchema", []):
        args += ["--exclude-schema", schema]
    if "ignoreFile" in case:
        args += ["--ignore-file", str(root / case["ignoreFile"])]
    return args


@pytest.mark.parametrize("case", cases("unused"), ids=lambda c: c["name"])
def test_unused_fixture_output(case: dict[str, Any]) -> None:
    result = run(*unused_args(case))
    assert result.exit_code == 0, result.stderr
    assert result.stdout == expected_text("unused", case["expected"])
    assert schema_errors("lineage-unused.v1.schema.json", json.loads(result.stdout)) == []


def test_unused_categories_and_counting_rules() -> None:
    report = json.loads(expected_text("unused", "categories.expected.json"))
    got = {(i["id"], i["category"]) for i in report["items"]}
    assert got == {
        ("[audit].[log]", "table_unread"),
        ("[dbo].[old_codes]", "table_unread"),
        ("[dbo].[stage_import]", "table_write_only"),
        ("[dbo].[v_stale]", "view_unread"),
        ("[dbo].[usp_enc]", "procedure_uncalled"),
        ("[dbo].[usp_load]", "procedure_uncalled"),
        ("[dbo].[usp_report]", "procedure_uncalled"),
        ("[dbo].[fn_unused]", "function_uncalled"),
        ("[dbo].[usp_broken]", "broken_reference"),
    }
    reported = {i["id"] for i in report["items"]}
    assert "[dbo].[lookup_status]" not in reported  # fk parent counts as used
    assert "[dbo].[usp_ref]" not in reported  # a `references` edge counts as a use
    assert "[dbo].[orders]" not in reported
    assert {i["confidence"] for i in report["items"]} == {"high"}
    broken = next(i for i in report["items"] if i["category"] == "broken_reference")
    assert broken["missing"] == "[dbo].[missing_tbl]"
    assert report["summary"]["total"] == len(report["items"])


def test_unused_fk_child_side_and_self_edges_do_not_count() -> None:
    graph = load_graph(FIXTURES / "unused" / "categories.json")
    graph["edges"].append(
        {
            "id": "calls:[dbo].[usp_load]->[dbo].[usp_load]",
            "from": "[dbo].[usp_load]",
            "to": "[dbo].[usp_load]",
            "kind": "calls",
            "source": "parsed",
        }
    )
    ids = {i["id"] for i in find_unused(graph)["items"]}
    assert "[dbo].[usp_load]" in ids


def test_unused_low_confidence_with_dynamic_sql() -> None:
    report = json.loads(expected_text("unused", "dynamic_sql.expected.json"))
    assert {i["confidence"] for i in report["items"]} == {"low"}
    assert report["summary"]["high"] == 0
    assert report["summary"]["low"] == report["summary"]["total"]


def test_unused_filters() -> None:
    report = json.loads(expected_text("unused", "filtered.expected.json"))
    ids = {i["id"] for i in report["items"]}
    assert "[audit].[log]" not in ids  # --exclude-schema
    assert "[dbo].[stage_import]" not in ids  # glob on node id
    assert "[dbo].[usp_load]" not in ids  # dotted schema.name form
    assert "[dbo].[old_codes]" in ids


def test_unused_broken_reference_from_unresolved_stub_in_merged_graph() -> None:
    report = json.loads(expected_text("unused", "merged_stub.expected.json"))
    broken = [i for i in report["items"] if i["category"] == "broken_reference"]
    assert [(i["id"], i["missing"]) for i in broken] == [
        ("[salesdb].[dbo].[usp_sync]", "[crmdb].[dbo].[nothing]")
    ]  # [otherdb] is not a merged source, so that stub is just external


def test_unused_never_claims_safe_to_drop() -> None:
    graph = FIXTURES / "unused" / "categories.json"
    human = run("unused", "-i", graph).stdout
    assert NOTICE in human
    assert "safe to drop" not in human.lower()
    as_json = run("unused", "-i", graph, "--json").stdout
    assert "safe to drop" not in as_json.lower()
    items = json.loads(as_json)["items"]
    assert all(NOTICE in i["reason"] for i in items if i["category"] != "broken_reference")
    # the notice is printed even when nothing is found
    clean = FIXTURES / "diff" / "identical" / "a.json"
    assert NOTICE in run("unused", "-i", clean).stdout


def test_unused_default_ignore_file(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.chdir(tmp_path)
    graph = FIXTURES / "unused" / "categories.json"
    before = json.loads(run("unused", "-i", graph, "--json").stdout)
    (tmp_path / ".noesis-lineage-ignore").write_text("[dbo].[old_*]\n", encoding="utf-8")
    after = json.loads(run("unused", "-i", graph, "--json").stdout)
    assert before["summary"]["total"] - after["summary"]["total"] == 1


def test_unused_invalid_input_exits_2(tmp_path: Path) -> None:
    graph = FIXTURES / "unused" / "categories.json"
    assert run("unused", "-i", tmp_path / "missing.json").exit_code == 2
    assert run("unused", "-i", graph, "--ignore-file", tmp_path / "nope.txt").exit_code == 2


# ---------------------------------------------------------------- schemas / validate


def test_schema_accepts_new_graph_fields() -> None:
    """M1 additions (script nodes, database/server, parameters, via, sources) validate."""
    graph = load_graph(FIXTURES / "merge" / "stubs.expected.json")
    graph["nodes"].append(
        {
            "id": "[~files].[sql/seed.sql]",
            "type": "script",
            "schema": "~files",
            "name": "sql/seed.sql",
            "origin": "ddl",
            "source": {"file": "sql/seed.sql", "line": 1},
        }
    )
    validate_graph(graph)
    graph["nodes"][-1]["parseStatus"] = "ok"  # parseStatus must stay absent for non-modules
    with pytest.raises(Exception, match="parseStatus"):
        validate_graph(graph)


def test_offline_modules_import_no_network_or_driver_code() -> None:
    code = (
        "import sys, noesis_lineage.diff, noesis_lineage.merge, noesis_lineage.unused, "
        "noesis_lineage.analysis;"
        "bad=[m for m in sys.modules if m.split('.')[0] in ('httpx','pyodbc','pg8000','requests') "
        "or m.startswith(('noesis_lineage.share','noesis_lineage.catalog.mssql','noesis_lineage.catalog.postgres'))];"
        "print(bad)"
    )
    out = subprocess.run(
        [sys.executable, "-I", "-c", code], capture_output=True, text=True, check=True
    )
    assert out.stdout.strip() == "[]"
