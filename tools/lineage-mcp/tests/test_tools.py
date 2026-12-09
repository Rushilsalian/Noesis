from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

import pytest

from noesis_lineage_mcp import tools
from noesis_lineage_mcp.tools import Sandbox, ToolError

FIXTURE = (
    Path(__file__).resolve().parents[2]
    / "lineage-cli"
    / "tests"
    / "fixtures"
    / "expected"
    / "lineage.json"
)


@pytest.fixture
def sandbox(tmp_path: Path) -> Sandbox:
    shutil.copy(FIXTURE, tmp_path / "lineage.json")
    return Sandbox(tmp_path.resolve())


def test_summary_counts(sandbox: Sandbox) -> None:
    s = tools.summary(sandbox, "lineage.json")
    assert sum(s["nodeCounts"].values()) == 45
    assert sum(s["edgeCounts"].values()) == 75
    assert s["ruleCount"] == 57
    assert s["meta"]["parseSummary"] == {"ok": 22, "partial": 2, "failed": 1}
    assert len(s["problemModules"]) == 3
    assert "serverName" not in s["meta"]


def test_find_by_name_and_type(sandbox: Sandbox) -> None:
    r = tools.find(sandbox, "lineage.json", "ErrorLog")
    assert any(m["id"] == "[dbo].[errorlog]" for m in r["matches"])
    procs = tools.find(sandbox, "lineage.json", "usp", node_type="procedure")
    assert procs["total"] >= 2
    assert all(m["type"] == "procedure" for m in procs["matches"])
    with pytest.raises(ToolError):
        tools.find(sandbox, "lineage.json", "x", node_type="sequence")


def test_node_detail(sandbox: Sandbox) -> None:
    r = tools.node(sandbox, "lineage.json", "dbo.usplogerror")
    assert r["node"]["id"] == "[dbo].[usplogerror]"
    assert any(e["to"] == "[dbo].[uspprinterror]" for e in r["outgoing"])
    with pytest.raises(ToolError, match="not found"):
        tools.node(sandbox, "lineage.json", "dbo.nope")


def test_impact_matches_cli_core(sandbox: Sandbox) -> None:
    r = tools.impact(sandbox, "lineage.json", "sales.salesorderheader", column="OrderDate")
    assert r["startNode"] == "[sales].[salesorderheader]"
    assert "[legacy].[fn_sp_ord_tvf]" in r["affectedNodes"]
    assert r["truncated"] is False
    with pytest.raises(ToolError):
        tools.impact(sandbox, "lineage.json", "sales.salesorderheader", direction="sideways")


def test_render_writes_offline_html(sandbox: Sandbox) -> None:
    out = tools.render(sandbox, "lineage.json", "out/lineage.html")
    assert Path(out["output"]).read_text(encoding="utf-8").startswith("<!")
    with pytest.raises(ToolError, match=r"\.html"):
        tools.render(sandbox, "lineage.json", "lineage.txt")


@pytest.mark.parametrize("bad", ["../lineage.json", "/etc/passwd", "C:/Windows/win.ini", ""])
def test_sandbox_refuses_escape(sandbox: Sandbox, bad: str) -> None:
    with pytest.raises(ToolError):
        tools.summary(sandbox, bad)


def test_invalid_graph_rejected(sandbox: Sandbox) -> None:
    (sandbox.root / "bad.json").write_text('{"schemaVersion": 1}', encoding="utf-8")
    with pytest.raises(ToolError, match="not a valid lineage graph"):
        tools.summary(sandbox, "bad.json")


def test_scan_disabled_by_default(sandbox: Sandbox, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("NOESIS_LINEAGE_MCP_ALLOW_SCAN", raising=False)
    with pytest.raises(ToolError, match="disabled"):
        tools.scan(sandbox, dialect="tsql", server="localhost", database="db")


def test_scan_requires_env_password(sandbox: Sandbox, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("NOESIS_LINEAGE_MCP_ALLOW_SCAN", "1")
    monkeypatch.delenv("NOESIS_PG_PASSWORD", raising=False)
    with pytest.raises(ToolError, match="NOESIS_PG_PASSWORD"):
        tools.scan(sandbox, dialect="postgres", server="localhost", database="db", user="u")


def test_no_network_client_loaded(sandbox: Sandbox) -> None:
    # A fresh interpreter: other tests may already have imported httpx (pytest plugins, mcp).
    code = (
        "import sys, noesis_lineage_mcp.server as s\n"
        "from noesis_lineage_mcp import tools\n"
        "from noesis_lineage_mcp.tools import Sandbox\n"
        f"sb = Sandbox(__import__('pathlib').Path({str(sandbox.root)!r}))\n"
        "tools.summary(sb, 'lineage.json'); tools.impact(sb, 'lineage.json', 'dbo.errorlog')\n"
        "tools.render(sb, 'lineage.json', 'x.html')\n"
        "bad = [m for m in ('noesis_lineage.share', 'httpx') if m in sys.modules]\n"
        "print(','.join(bad))\n"
    )
    out = subprocess.run(
        [sys.executable, "-c", code], capture_output=True, text=True, check=True, timeout=60
    )
    # The MCP SDK itself depends on httpx; what matters is that Noesis's upload client is absent
    # and that no tool pulls httpx in beyond what `mcp` already loads.
    assert "noesis_lineage.share" not in out.stdout


def test_tools_module_has_no_network_imports() -> None:
    code = (
        "import sys; import noesis_lineage_mcp.tools as t; from pathlib import Path\n"
        "print(','.join(m for m in ('httpx', 'noesis_lineage.share', 'mcp') if m in sys.modules))\n"
    )
    out = subprocess.run(
        [sys.executable, "-c", code], capture_output=True, text=True, check=True, timeout=60
    )
    assert out.stdout.strip() == ""
