"""Per-object assertions against legacy_expected.yaml (qa will own the final parse tests)."""

from __future__ import annotations

from typing import Any

import pytest
import yaml

from conftest import FIXTURES
from noesis_lineage.parse.resolve import node_id

EXPECTED = yaml.safe_load((FIXTURES / "legacy_expected.yaml").read_text(encoding="utf-8"))
OBJECTS: list[dict[str, Any]] = EXPECTED["objects"]


def _ids(names: list[str]) -> set[str]:
    return {node_id(*n.split(".")) for n in names}


def _edge_set(graph: dict[str, Any], kind: str, module: str, *, end: str) -> set[str]:
    other = "from" if end == "to" else "to"
    return {e[other] for e in graph["edges"] if e["kind"] == kind and e[end] == module}


@pytest.mark.parametrize("obj", OBJECTS, ids=[o["name"] for o in OBJECTS])
def test_object_matches_expected(obj: dict[str, Any], fixture_graph: dict[str, Any]) -> None:
    module = node_id(*obj["name"].split("."))
    nodes = {n["id"]: n for n in fixture_graph["nodes"]}
    node = nodes[module]
    assert node["parseStatus"] == obj["status"]

    reads = _edge_set(fixture_graph, "reads", module, end="to")
    optional = _ids(obj.get("reads_optional", []))
    assert _ids(obj["reads"]) <= reads
    assert reads - _ids(obj["reads"]) <= optional
    assert {
        e["to"] for e in fixture_graph["edges"] if e["kind"] == "writes" and e["from"] == module
    } == _ids(obj["writes"])
    assert {
        e["to"] for e in fixture_graph["edges"] if e["kind"] == "calls" and e["from"] == module
    } == _ids(obj["calls"])
    refs = {
        e["to"] for e in fixture_graph["edges"] if e["kind"] == "references" and e["from"] == module
    }
    assert refs == _ids(obj.get("references", []))

    codes = {i["code"] for i in node.get("parseIssues", [])}
    if obj["status"] == "ok":
        assert codes == set()
    else:
        assert codes, "partial/failed objects must carry at least one issue"
    if "issue_codes" in obj:
        assert codes == set(obj["issue_codes"])
    if obj["status"] == "partial":
        assert "dynamic_sql" in codes


def test_status_summary_and_gate(fixture_graph: dict[str, Any]) -> None:
    summary = EXPECTED["summary"]
    statuses = [
        nodes["parseStatus"]
        for nodes in fixture_graph["nodes"]
        if nodes["schema"] == "legacy" and "parseStatus" in nodes
    ]
    assert len(statuses) == summary["total_objects"] == len(OBJECTS)
    ok = statuses.count("ok")
    assert (ok, statuses.count("partial"), statuses.count("failed")) == (
        summary["ok"],
        summary["partial"],
        summary["failed"],
    )
    # Gate: ok >= 90% of parseable objects. Encrypted modules cannot be read by any parser.
    encrypted = sum(
        1
        for n in fixture_graph["nodes"]
        if any(i["code"] == "encrypted" for i in n.get("parseIssues", []))
    )
    assert ok / (len(statuses) - encrypted) >= summary["gate_threshold"]  # 18/20 = 0.90


def test_temp_tables_never_become_nodes(fixture_graph: dict[str, Any]) -> None:
    assert not [n for n in fixture_graph["nodes"] if "#" in n["id"] or "@" in n["id"]]
