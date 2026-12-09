"""Tests for the noesis-lineage skill script (stdlib only; run with pytest)."""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT.parent / "lineage-cli" / "tests" / "fixtures" / "expected" / "lineage.json"
_spec = importlib.util.spec_from_file_location(
    "lineage_query", ROOT / "noesis-lineage" / "scripts" / "lineage_query.py"
)
assert _spec
assert _spec.loader
lq = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(lq)


def run(capsys: pytest.CaptureFixture[str], *argv: str) -> tuple[int, dict[str, Any]]:
    code = lq.main(list(argv))
    out = capsys.readouterr().out
    return code, (json.loads(out) if out else {})


def test_summary(capsys: pytest.CaptureFixture[str]) -> None:
    code, out = run(capsys, "summary", str(FIXTURE))
    assert code == 0
    assert sum(out["nodeCounts"].values()) == 45
    assert out["meta"]["parseSummary"] == {"ok": 22, "partial": 2, "failed": 1}


def test_find_and_type_filter(capsys: pytest.CaptureFixture[str]) -> None:
    code, out = run(capsys, "find", str(FIXTURE), "usp", "--type", "procedure")
    assert code == 0
    assert out["total"] >= 2
    assert all(m["type"] == "procedure" for m in out["matches"])


def test_node_includes_column_edges(capsys: pytest.CaptureFixture[str]) -> None:
    code, out = run(capsys, "node", str(FIXTURE), "sales.salesorderheader")
    assert code == 0
    assert out["node"]["id"] == "[sales].[salesorderheader]"
    assert out["columnEdgesOut"]


def test_errors_exit_2(capsys: pytest.CaptureFixture[str], tmp_path: Path) -> None:
    assert lq.main(["node", str(FIXTURE), "dbo.nope"]) == 2
    bad = tmp_path / "x.json"
    bad.write_text("{}", encoding="utf-8")
    assert lq.main(["summary", str(bad)]) == 2
    assert lq.main(["summary", str(tmp_path / "missing.json")]) == 2
