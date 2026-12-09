"""Tool logic for the Lineage MCP server.

Every function here is plain Python over ``noesis_lineage`` so it can be tested without an MCP
client. Nothing in this module makes a network request: ``share``/``login`` are not exposed
(CLAUDE.md rule 10), and database passwords are read from the environment only, never from tool
arguments, so they never reach the model's context or a transcript.
"""

from __future__ import annotations

import json
import os
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from noesis_lineage.impact import compute_impact, resolve_node_id
from noesis_lineage.validate import validate_graph

MAX_GRAPH_BYTES = 50 * 1024 * 1024
MAX_HOPS = 500
MAX_EDGES_PER_SIDE = 200
MAX_FIND = 100
NODE_TYPES = frozenset({"table", "view", "procedure", "function", "external"})


class ToolError(Exception):
    """A user-facing error; its message is safe to return to the model."""


@dataclass(frozen=True, slots=True)
class Sandbox:
    """Every path a tool touches must resolve inside ``root``."""

    root: Path

    @classmethod
    def from_env(cls) -> Sandbox:
        raw = os.environ.get("NOESIS_LINEAGE_ROOT")
        return cls(Path(raw).resolve() if raw else Path.cwd().resolve())

    def resolve(self, path: str) -> Path:
        if not path or "\x00" in path:
            raise ToolError("path is required")
        candidate = Path(path)
        full = (candidate if candidate.is_absolute() else self.root / candidate).resolve()
        if not full.is_relative_to(self.root):
            raise ToolError(f"path must be inside {self.root} (set NOESIS_LINEAGE_ROOT to change)")
        return full


def load_graph(sandbox: Sandbox, path: str) -> dict[str, Any]:
    file = sandbox.resolve(path)
    if not file.is_file():
        raise ToolError(f"{path} not found; run lineage_scan or `noesis-lineage scan` first")
    if file.stat().st_size > MAX_GRAPH_BYTES:
        raise ToolError(f"{path} is larger than {MAX_GRAPH_BYTES // (1024 * 1024)} MiB")
    try:
        data = json.loads(file.read_text(encoding="utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ToolError(f"{path} is not valid JSON: {exc}") from None
    if not isinstance(data, dict):
        raise ToolError(f"{path} is not a lineage graph")
    try:
        validate_graph(data)
    except Exception as exc:  # GraphValidationError carries the details
        errors = getattr(exc, "errors", None) or [str(exc)]
        raise ToolError(f"{path} is not a valid lineage graph: {'; '.join(errors[:5])}") from None
    return data


def _brief(node: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {k: node[k] for k in ("id", "type", "schema", "name") if k in node}
    if "parseStatus" in node:
        out["parseStatus"] = node["parseStatus"]
    return out


def summary(sandbox: Sandbox, path: str) -> dict[str, Any]:
    g = load_graph(sandbox, path)
    nodes: list[dict[str, Any]] = g["nodes"]
    meta = {k: v for k, v in g["meta"].items() if k not in ("serverName", "databaseName")}
    problems = [
        {**_brief(n), "issues": [i["code"] for i in n.get("parseIssues", [])]}
        for n in nodes
        if n.get("parseStatus") in ("partial", "failed")
    ]
    return {
        "meta": meta,
        "nodeCounts": dict(Counter(n["type"] for n in nodes)),
        "edgeCounts": dict(Counter(e["kind"] for e in g["edges"])),
        "columnEdgeCount": len(g.get("columnEdges") or []),
        "ruleCount": len(g["rules"]),
        "problemModules": problems[:50],
        "problemModulesTruncated": len(problems) > 50,
    }


def find(
    sandbox: Sandbox, path: str, query: str, node_type: str | None = None, limit: int = 25
) -> dict[str, Any]:
    if node_type is not None and node_type not in NODE_TYPES:
        raise ToolError(f"type must be one of {', '.join(sorted(NODE_TYPES))}")
    limit = max(1, min(limit, MAX_FIND))
    needle = query.strip().lower()
    g = load_graph(sandbox, path)
    hits = [
        _brief(n)
        for n in g["nodes"]
        if (node_type is None or n["type"] == node_type)
        and (needle in n["id"] or needle in f"{n['schema']}.{n['name']}".lower())
    ]
    return {"matches": hits[:limit], "total": len(hits)}


def node(sandbox: Sandbox, path: str, target: str) -> dict[str, Any]:
    g = load_graph(sandbox, path)
    try:
        node_id = resolve_node_id(g, target)
    except ValueError as exc:
        raise ToolError(str(exc)) from None
    detail = next(n for n in g["nodes"] if n["id"] == node_id)
    detail = {k: v for k, v in detail.items() if k != "sql"}
    incoming = [e for e in g["edges"] if e["to"] == node_id]
    outgoing = [e for e in g["edges"] if e["from"] == node_id]
    return {
        "node": detail,
        "incoming": incoming[:MAX_EDGES_PER_SIDE],
        "outgoing": outgoing[:MAX_EDGES_PER_SIDE],
        "edgesTruncated": max(len(incoming), len(outgoing)) > MAX_EDGES_PER_SIDE,
        "rules": [r for r in g["rules"] if r["nodeId"] == node_id],
    }


def impact(
    sandbox: Sandbox,
    path: str,
    target: str,
    column: str | None = None,
    direction: str = "down",
    max_depth: int = 20,
) -> dict[str, Any]:
    g = load_graph(sandbox, path)
    try:
        result = compute_impact(
            g, target, column=column, direction=direction, max_depth=max(1, min(max_depth, 100))
        ).to_dict()
    except ValueError as exc:
        raise ToolError(str(exc)) from None
    hops: list[dict[str, Any]] = result["hops"]
    result["hopCount"] = len(hops)
    result["truncated"] = len(hops) > MAX_HOPS
    result["hops"] = hops[:MAX_HOPS]
    return result


def render(sandbox: Sandbox, path: str, output: str) -> dict[str, Any]:
    from noesis_lineage.render import RenderError, render_file

    load_graph(sandbox, path)  # sandbox, size and validity checks
    out = sandbox.resolve(output)
    if out.suffix.lower() != ".html":
        raise ToolError("output must end in .html")
    out.parent.mkdir(parents=True, exist_ok=True)
    try:
        render_file(sandbox.resolve(path), out)
    except RenderError as exc:
        raise ToolError(str(exc)) from None
    return {"output": str(out), "note": "Self-contained and offline; open it in a browser."}


def scan(
    sandbox: Sandbox,
    *,
    dialect: str,
    server: str,
    database: str,
    output: str = "lineage.json",
    user: str | None = None,
    port: int = 5432,
    auth: str = "sql",
    schemas: list[str] | None = None,
    include_sql: bool = False,
    trust_server_certificate: bool = False,
) -> dict[str, Any]:
    """Read-only catalog scan. Disabled unless NOESIS_LINEAGE_MCP_ALLOW_SCAN=1."""
    if os.environ.get("NOESIS_LINEAGE_MCP_ALLOW_SCAN") != "1":
        raise ToolError(
            "scan is disabled. Set NOESIS_LINEAGE_MCP_ALLOW_SCAN=1 in the server's env, "
            "or run `noesis-lineage scan` in a terminal."
        )
    from noesis_lineage.catalog.mssql import ConnectionSettings, MssqlCatalogSource
    from noesis_lineage.catalog.postgres import PgConnectionSettings, PostgresCatalogSource
    from noesis_lineage.catalog.source import CatalogError, CatalogSource
    from noesis_lineage.graph import GraphOptions
    from noesis_lineage.scan import ScanSettings, run_scan, write_graph
    from noesis_lineage.validate import GraphValidationError

    out = sandbox.resolve(output)
    if out.suffix.lower() != ".json":
        raise ToolError("output must end in .json")
    out.parent.mkdir(parents=True, exist_ok=True)
    source: CatalogSource
    if dialect == "postgres":
        pg_user = user or os.environ.get("NOESIS_PG_USER")
        password = os.environ.get("NOESIS_PG_PASSWORD")
        if not pg_user or password is None:
            raise ToolError("set NOESIS_PG_USER and NOESIS_PG_PASSWORD in the MCP server's env")
        source = PostgresCatalogSource(
            PgConnectionSettings(
                host=server, port=port, database=database, user=pg_user, password=password
            )
        )
    elif dialect == "tsql":
        if auth not in ("sql", "windows", "entra"):
            raise ToolError("auth must be sql, windows or entra")
        ms_user = user or os.environ.get("NOESIS_MSSQL_USER")
        ms_password = os.environ.get("NOESIS_MSSQL_PASSWORD")
        if auth == "sql" and (not ms_user or ms_password is None):
            raise ToolError(
                "set NOESIS_MSSQL_USER and NOESIS_MSSQL_PASSWORD in the MCP server's env"
            )
        source = MssqlCatalogSource(
            ConnectionSettings(
                server=server,
                database=database,
                auth=auth,
                user=ms_user,
                password=ms_password if auth == "sql" else None,
                trust_server_certificate=trust_server_certificate,
            )
        )
    else:
        raise ToolError("dialect must be tsql or postgres")

    settings = ScanSettings(
        graph=GraphOptions(
            schemas=tuple(schemas or ()),
            include_sql=include_sql,
            server_name=server,
            dialect=dialect,
        )
    )
    try:
        result = run_scan(source, settings)
    except CatalogError as exc:
        raise ToolError(str(exc)) from None
    except GraphValidationError as exc:
        raise ToolError(f"generated graph failed validation: {'; '.join(exc.errors[:5])}") from None
    write_graph(result, out)
    return {
        "output": str(out),
        "nodes": len(result.graph["nodes"]),
        "edges": len(result.graph["edges"]),
        "parseSummary": result.graph["meta"]["parseSummary"],
        "warnings": result.warnings[:20],
        "uploaded": False,
    }
