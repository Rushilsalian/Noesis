"""Golden output, CLI wiring, the no-network guarantee and the import guard."""

from __future__ import annotations

import ast
import json
from pathlib import Path
from typing import Any

import pytest
from typer.testing import CliRunner

import noesis_lineage.cli as cli_module
from conftest import FIXTURES, scan_fixtures, snapshot_source
from noesis_lineage.catalog.mssql import ConnectionSettings
from noesis_lineage.catalog.source import CatalogSource
from noesis_lineage.cli import app
from noesis_lineage.graph import GraphOptions
from noesis_lineage.validate import validate_graph

SRC = Path(cli_module.__file__).parent
FORBIDDEN = {"httpx", "requests", "urllib.request", "http.client", "urllib3", "aiohttp"}


def test_golden_matches_fresh_scan() -> None:
    golden = json.loads((FIXTURES / "expected" / "lineage.json").read_text(encoding="utf-8"))
    assert scan_fixtures().graph == golden


def test_golden_validates_and_has_expected_shape() -> None:
    golden = json.loads((FIXTURES / "expected" / "lineage.json").read_text(encoding="utf-8"))
    validate_graph(golden)
    assert golden["schemaVersion"] == 1
    assert golden["meta"]["parseSummary"] == {"ok": 22, "partial": 2, "failed": 1}
    kinds = {e["kind"] for e in golden["edges"]}
    assert kinds == {"reads", "writes", "calls", "fk", "references"}
    assert {r["kind"] for r in golden["rules"]} == {"filter", "join", "aggregation"}


def test_golden_is_lf_only() -> None:
    assert b"\r" not in (FIXTURES / "expected" / "lineage.json").read_bytes()


def test_output_is_deterministic() -> None:
    assert scan_fixtures().graph == scan_fixtures().graph


def test_include_options() -> None:
    graph = scan_fixtures(
        GraphOptions(include_sql=True, include_names=True, row_counts=True, server_name="srv")
    ).graph
    validate_graph(graph)
    assert graph["meta"]["databaseName"] == "AdventureWorks2022"
    assert graph["meta"]["serverName"] == "srv"
    sql_nodes = [n for n in graph["nodes"] if "sql" in n]
    assert sql_nodes
    assert all("sql" not in n for n in graph["nodes"] if n["name"] == "usp_enc_stub")
    assert any(n.get("rowCount") == 31465 for n in graph["nodes"])


def test_schema_filter_keeps_referenced_nodes_and_validates() -> None:
    graph = scan_fixtures(GraphOptions(schemas=("legacy",))).graph
    validate_graph(graph)
    outside = [
        n
        for n in graph["nodes"]
        if n["type"] in {"view", "procedure", "function"} and n["schema"] != "legacy"
    ]
    assert [n["id"] for n in outside] == ["[dbo].[usplogerror]"]
    assert outside[0]["parseIssues"][0]["code"] == "unsupported_statement"
    assert "[sales].[salesorderheader]" in {n["id"] for n in graph["nodes"]}
    assert "[dbo].[usplogerror]" in {n["id"] for n in graph["nodes"]}  # called from legacy


def _invoke(monkeypatch: pytest.MonkeyPatch, tmp_path: Path, *extra: str) -> Any:
    def fake_make_source(settings: ConnectionSettings) -> CatalogSource:
        assert settings.database == "AdventureWorks2022"
        return snapshot_source()

    monkeypatch.setattr(cli_module, "make_source", fake_make_source)
    return CliRunner().invoke(
        app,
        [
            "scan",
            "--server",
            "localhost",
            "--database",
            "AdventureWorks2022",
            "--auth",
            "windows",
            "-o",
            str(tmp_path / "lineage.json"),
            *extra,
        ],
    )


@pytest.mark.usefixtures("no_network")
def test_scan_runs_with_all_sockets_blocked(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    result = _invoke(monkeypatch, tmp_path, "--dump-catalog", str(tmp_path / "dump"))
    assert result.exit_code == 0, result.output
    graph = json.loads((tmp_path / "lineage.json").read_text(encoding="utf-8"))
    validate_graph(graph)
    assert (tmp_path / "dump" / "catalog.json").exists()
    assert "Nothing was uploaded" in result.output


def test_dumped_catalog_round_trips(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    from noesis_lineage.catalog.snapshot import SnapshotCatalogSource

    result = _invoke(monkeypatch, tmp_path, "--dump-catalog", str(tmp_path / "dump"))
    assert result.exit_code == 0, result.output
    again = SnapshotCatalogSource([tmp_path / "dump" / "catalog.json"])
    from conftest import FIXED_NOW
    from noesis_lineage.scan import ScanSettings, run_scan

    graph = run_scan(again, ScanSettings(GraphOptions()), now=FIXED_NOW).graph
    assert graph == scan_fixtures().graph


def test_cli_refuses_sql_auth_without_user(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("NOESIS_MSSQL_USER", raising=False)
    result = CliRunner().invoke(app, ["scan", "--server", "s", "--database", "d"])
    assert result.exit_code == 2


def test_version_flag() -> None:
    result = CliRunner().invoke(app, ["--version"])
    assert result.exit_code == 0
    assert result.output.startswith("noesis-lineage ")


def test_max_objects_aborts(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    result = _invoke(monkeypatch, tmp_path, "--max-objects", "3")
    assert result.exit_code == 1
    assert "max-objects" in result.output
    assert not (tmp_path / "lineage.json").exists()


# -- import guard ---------------------------------------------------------------------------
def _top_level_nodes(tree: ast.AST) -> list[ast.AST]:
    """All nodes except those inside function bodies (lazy imports run only on demand)."""
    out: list[ast.AST] = []
    stack: list[ast.AST] = [tree]
    while stack:
        node = stack.pop()
        out.append(node)
        if isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef | ast.Lambda):
            continue
        stack.extend(ast.iter_child_nodes(node))
    return out


def _imports(path: Path, *, top_level_only: bool = False) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"))
    found: set[str] = set()
    package = ".".join(path.relative_to(SRC.parent).with_suffix("").parts[:-1])
    nodes = _top_level_nodes(tree) if top_level_only else list(ast.walk(tree))
    for node in nodes:
        if isinstance(node, ast.Import):
            found.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            base = node.module or ""
            if node.level:
                parts = package.split(".")
                base = ".".join(parts[: len(parts) - node.level + 1] + ([base] if base else []))
            found.add(base)
            found.update(f"{base}.{alias.name}" for alias in node.names)
    return found


def _module_file(name: str) -> Path | None:
    rel = Path(*name.split("."))
    for candidate in (SRC.parent / rel.with_suffix(".py"), SRC.parent / rel / "__init__.py"):
        if candidate.exists():
            return candidate
    return None


def _closure(entry: str) -> dict[str, set[str]]:
    seen: dict[str, set[str]] = {}
    todo = [entry]
    while todo:
        name = todo.pop()
        if name in seen or not name.startswith("noesis_lineage"):
            continue
        path = _module_file(name)
        if path is None:
            continue
        seen[name] = _imports(path, top_level_only=True)
        todo.extend(seen[name])
    return seen


def _is_network(name: str) -> bool:
    return any(name == f or name.startswith(f + ".") for f in FORBIDDEN)


def _is_forbidden(name: str) -> bool:
    return _is_network(name) or name.startswith("noesis_lineage.share")


def test_scan_and_render_import_closure_has_no_network_modules() -> None:
    closure = _closure("noesis_lineage.cli")
    assert "noesis_lineage.scan" in closure
    assert "noesis_lineage.parse.module" in closure
    offenders = {mod: sorted(i for i in imps if _is_forbidden(i)) for mod, imps in closure.items()}
    assert {m: o for m, o in offenders.items() if o} == {}
    render_closure = _closure("noesis_lineage.render")
    assert not [m for m, imps in render_closure.items() if any(_is_forbidden(i) for i in imps)]


@pytest.mark.parametrize(
    "entry",
    [
        "noesis_lineage.diff",
        "noesis_lineage.merge",
        "noesis_lineage.unused",
        "noesis_lineage.scan",
        "noesis_lineage.scanfiles",
        "noesis_lineage.scandbt",
    ],
)
def test_analysis_commands_import_closure_is_offline_and_driverless(entry: str) -> None:
    closure = _closure(entry)
    assert entry in closure
    drivers = (
        "pyodbc",
        "pg8000",
        "pymysql",
        "oracledb",
        "snowflake",
        "noesis_lineage.catalog.mssql",
        "noesis_lineage.catalog.postgres",
        "noesis_lineage.catalog.mysql",
        "noesis_lineage.catalog.oracle",
        "noesis_lineage.catalog.snowflake",
    )
    bad = {
        mod: sorted(
            i
            for i in imps
            if _is_forbidden(i) or any(i == d or i.startswith(d + ".") for d in drivers)
        )
        for mod, imps in closure.items()
    }
    assert {m: o for m, o in bad.items() if o} == {}


def test_no_source_file_outside_share_imports_network_modules() -> None:
    offenders: dict[str, list[str]] = {}
    for path in SRC.rglob("*.py"):
        if path.relative_to(SRC).parts[0] == "share":
            continue
        bad = sorted(i for i in _imports(path) if _is_network(i))
        if bad:
            offenders[str(path.relative_to(SRC))] = bad
    assert offenders == {}


def test_cli_imports_share_only_inside_command_bodies() -> None:
    cli_file = SRC / "cli.py"
    assert not [i for i in _imports(cli_file, top_level_only=True) if "share" in i]
    assert [i for i in _imports(cli_file) if i.startswith("noesis_lineage.share")]


def test_importing_the_cli_does_not_load_network_code() -> None:
    import subprocess
    import sys

    code = (
        "import sys, noesis_lineage.cli, noesis_lineage.render;"
        "bad=[m for m in ('httpx','urllib.request','http.client','noesis_lineage.share') if m in sys.modules];"
        "print(bad)"
    )
    out = subprocess.run(
        [sys.executable, "-I", "-c", code], capture_output=True, text=True, check=True
    )
    assert out.stdout.strip() == "[]"
