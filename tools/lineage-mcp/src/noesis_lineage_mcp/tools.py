"""Tool logic for the Lineage MCP server.

Every function here is plain Python over ``noesis_lineage`` so it can be tested without an MCP
client. Nothing in this module makes a network request except the opt-in ``scan``, which talks
only to the database configured in the server's environment: ``share``/``login`` are not
exposed (CLAUDE.md rule 10), and connection details and passwords come from the environment
only, never from tool arguments, so a prompt-injected model can neither read them nor point
them at another host.

Graph content (object names, column names, rules, parse messages) is written by whoever owns
the database or the file: it is untrusted data, and long strings are clipped before they reach
the model.
"""

from __future__ import annotations

import json
import os
from collections import Counter
from dataclasses import dataclass
from pathlib import Path, PurePosixPath, PureWindowsPath
from typing import Any

from noesis_lineage.impact import compute_impact, resolve_node_id
from noesis_lineage.validate import GraphValidationError, validate_graph

MAX_GRAPH_BYTES = 512 * 1024 * 1024
MAX_HOPS = 500
MAX_EDGES_PER_SIDE = 200
MAX_FIND = 100
MAX_TEXT = 500
MAX_LIST = 200
MAX_ER_HOPS = 3
MAX_ER_RELATIONSHIPS = 500
MAX_ER_COLUMNS = 64
MAX_ER_CHARS = 100_000  # for the tables, and again for the relationships
MAX_UNUSED = 500
MAX_MERGE_INPUTS = 20
MAX_SQL_FILES = 5000
FAIL_ON = frozenset({"removed", "removed-dependents", "parse-regressions", "any"})
UNUSED_CATEGORIES = frozenset(
    {
        "table_unread",
        "table_write_only",
        "view_unread",
        "procedure_uncalled",
        "function_uncalled",
        "broken_reference",
    }
)
FILE_DIALECTS = frozenset({"tsql", "postgres", "mysql", "oracle", "snowflake", "ansi"})
NODE_TYPES = frozenset({"table", "view", "procedure", "function", "trigger", "external"})
VIEWER_MARKER = 'id="noesis-lineage-data"'


class ToolError(Exception):
    """A user-facing error; its message is safe to return to the model."""


@dataclass(frozen=True, slots=True)
class Sandbox:
    """Every path a tool touches must be relative and resolve inside ``root``."""

    root: Path

    @classmethod
    def from_env(cls) -> Sandbox:
        raw = os.environ.get("NOESIS_LINEAGE_ROOT")
        return cls(Path(raw).resolve() if raw else Path.cwd().resolve())

    def resolve(self, path: str) -> Path:
        if not path or "\x00" in path:
            raise ToolError("path is required")
        # Lexical checks BEFORE touching the filesystem: resolving a UNC path (\\host\share)
        # would already open an SMB connection on Windows.
        win, posix = PureWindowsPath(path), PurePosixPath(path)
        if win.drive or win.root or posix.root or path.startswith(("\\", "/", "~")):
            raise ToolError("path must be relative to the allowed root")
        if any(part.startswith(".") for part in win.parts):
            raise ToolError("path must not contain '..' or hidden (dot) folders or files")
        full = (self.root / path).resolve()
        if not full.is_relative_to(self.root):
            raise ToolError(f"path must be inside {self.root} (set NOESIS_LINEAGE_ROOT to change)")
        return full


def _clip(value: Any) -> Any:
    """Clip long strings anywhere in a result: graph text is untrusted and can be huge."""
    if isinstance(value, str):
        return value if len(value) <= MAX_TEXT else value[:MAX_TEXT] + "…[clipped]"
    if isinstance(value, list):
        return [_clip(v) for v in value]
    if isinstance(value, dict):
        return {k: _clip(v) for k, v in value.items()}
    return value


def _clip_dict(value: dict[str, Any]) -> dict[str, Any]:
    return {k: _clip(v) for k, v in value.items()}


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
    except GraphValidationError as exc:
        raise ToolError(
            f"{path} is not a valid lineage graph: {'; '.join(exc.errors[:5])}"
        ) from None
    return data


def er(
    sandbox: Sandbox,
    path: str,
    schemas: list[str] | None = None,
    node_ref: str | None = None,
    hops: int = 1,
    limit: int = 50,
) -> dict[str, Any]:
    """Tables with their keys, and the declared foreign keys between them."""
    if not 1 <= hops <= MAX_ER_HOPS:
        raise ToolError(f"hops must be between 1 and {MAX_ER_HOPS}")
    limit = max(1, min(limit, MAX_LIST))
    graph = load_graph(sandbox, path)
    wanted = {s.lower() for s in schemas or []}
    tables = {
        n["id"]: n
        for n in graph["nodes"]
        if n["type"] == "table" and (not wanted or n["schema"].lower() in wanted)
    }
    links = [
        e for e in graph["edges"] if e["kind"] == "fk" and e["from"] in tables and e["to"] in tables
    ]
    near: dict[str, set[str]] = {}
    for e in links:
        near.setdefault(e["from"], set()).add(e["to"])
        near.setdefault(e["to"], set()).add(e["from"])
    if node_ref is None:
        ids = sorted(tables, key=lambda t: (-len(near.get(t, ())), t))
    else:
        try:
            start = resolve_node_id(graph, node_ref)
        except ValueError as exc:
            raise ToolError(str(exc)[:MAX_TEXT]) from None
        if start not in tables:
            raise ToolError(f"{start[:MAX_TEXT]} is not a table in the selected schemas")
        ids, seen, frontier = [start], {start}, [start]
        for _ in range(hops):
            frontier = sorted({o for t in frontier for o in near.get(t, ())} - seen)
            seen.update(frontier)
            ids += frontier
    shown = set(ids[:limit])
    relationships: list[dict[str, Any]] = []
    total = 0
    truncated = len(ids) > limit
    for e in links:
        if e["from"] not in shown or e["to"] not in shown:
            continue
        # Scans older than CLI 0.4.0 have one edge per pair of tables and no key details.
        keys = e.get("foreignKeys")
        if not keys:
            columns = e.get("columns", [])
            truncated = truncated or len(columns) > MAX_ER_COLUMNS
            keys = [{"columns": columns[:MAX_ER_COLUMNS]}]
        total += len(keys)
        room = MAX_ER_RELATIONSHIPS - len(relationships)
        relationships += [{"from": e["from"], "to": e["to"], **fk} for fk in keys[:room]]
    relationships = _within_budget(relationships)
    key_columns: dict[str, set[str]] = {}
    for r in relationships:
        key_columns.setdefault(r["from"], set()).update(c.lower() for c in r["columns"])
        key_columns.setdefault(r["to"], set()).update(c.lower() for c in r.get("refColumns", []))
    out: list[dict[str, Any]] = []
    for tid in ids[:limit]:
        t = tables[tid]
        primary = t.get("primaryKey", [])
        keep = key_columns.get(tid, set()) | {c.lower() for c in primary}
        columns = t.get("columns", [])
        key_cols = [c for c in columns if c["name"].lower() in keep]
        truncated = truncated or len(key_cols) > MAX_ER_COLUMNS
        out.append(
            {
                "id": tid,
                "primaryKey": primary,
                "columnCount": len(columns),
                "keyColumns": key_cols[:MAX_ER_COLUMNS],
            }
        )
    kept = _within_budget(out)
    if len(kept) < len(out):  # never return a relationship to a table that was cut
        truncated = True
        listed = {t["id"] for t in out[: len(kept)]}
        relationships = [r for r in relationships if r["from"] in listed and r["to"] in listed]
    return _clip_dict(
        {
            "tables": kept,
            "totalTables": len(ids),
            "relationships": relationships,
            "totalRelationships": total,
            "truncated": truncated or total > len(relationships),
            "hasPrimaryKeys": any("primaryKey" in t for t in tables.values()),
        }
    )


def _within_budget(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """The leading items, clipped, that together stay under ``MAX_ER_CHARS`` of JSON."""
    out: list[dict[str, Any]] = []
    used = 0
    for item in items:
        clipped = _clip_dict(item)
        used += len(json.dumps(clipped))
        if used > MAX_ER_CHARS:
            break
        out.append(clipped)
    return out


def _writable(out: Path, *, kind: str) -> None:
    """Refuse to overwrite a file that is not one of ours (package.json, docs/index.html, ...)."""
    if not out.exists():
        return
    if not out.is_file():
        raise ToolError(f"{out.name} exists and is not a file")
    head = out.read_bytes()[: 4 * 1024 * 1024].decode("utf-8", errors="replace")
    if kind == "html" and VIEWER_MARKER in head:
        return
    if kind == "json":
        try:
            data = json.loads(out.read_text(encoding="utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            data = None
        if isinstance(data, dict) and data.get("schemaVersion") == 1 and "nodes" in data:
            return
    raise ToolError(f"{out.name} exists and is not a lineage file; choose another output name")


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
    return _clip_dict(
        {
            "meta": meta,
            "nodeCounts": dict(Counter(n["type"] for n in nodes)),
            "edgeCounts": dict(Counter(e["kind"] for e in g["edges"])),
            "columnEdgeCount": len(g.get("columnEdges") or []),
            "ruleCount": len(g["rules"]),
            "problemModules": problems[:50],
            "problemModulesTruncated": len(problems) > 50,
        }
    )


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
    return _clip_dict({"matches": hits[:limit], "total": len(hits)})


def node(sandbox: Sandbox, path: str, target: str) -> dict[str, Any]:
    g = load_graph(sandbox, path)
    try:
        node_id = resolve_node_id(g, target)
    except ValueError as exc:
        raise ToolError(str(exc)[:MAX_TEXT]) from None
    detail = next(n for n in g["nodes"] if n["id"] == node_id)
    detail = {k: v for k, v in detail.items() if k != "sql"}
    incoming = [e for e in g["edges"] if e["to"] == node_id]
    outgoing = [e for e in g["edges"] if e["from"] == node_id]
    col_edges: list[dict[str, Any]] = g.get("columnEdges") or []
    col_in = [e for e in col_edges if e["toNode"] == node_id]
    col_out = [e for e in col_edges if e["fromNode"] == node_id]
    return _clip_dict(
        {
            "node": detail,
            "incoming": incoming[:MAX_EDGES_PER_SIDE],
            "outgoing": outgoing[:MAX_EDGES_PER_SIDE],
            "columnEdgesIn": col_in[:MAX_EDGES_PER_SIDE],
            "columnEdgesOut": col_out[:MAX_EDGES_PER_SIDE],
            "edgesTruncated": max(len(incoming), len(outgoing), len(col_in), len(col_out))
            > MAX_EDGES_PER_SIDE,
            "rules": [r for r in g["rules"] if r["nodeId"] == node_id],
        }
    )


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
        raise ToolError(str(exc)[:MAX_TEXT]) from None
    hops: list[dict[str, Any]] = result["hops"]
    result["hopCount"] = len(hops)
    result["truncated"] = len(hops) > MAX_HOPS
    result["hops"] = hops[:MAX_HOPS]
    return _clip_dict(result)


def render(sandbox: Sandbox, path: str, output: str) -> dict[str, Any]:
    from noesis_lineage.render import RenderError, render_html

    graph = load_graph(sandbox, path)
    out = sandbox.resolve(output)
    if out.suffix.lower() != ".html":
        raise ToolError("output must end in .html")
    _writable(out, kind="html")
    try:
        html = render_html(graph)  # the already-validated graph: no second read of `path`
    except RenderError as exc:
        raise ToolError(str(exc)) from None
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(html.encode("utf-8"))
    return {"output": str(out), "note": "Self-contained and offline; open it in a browser."}


def _cap_lists(value: Any, limit: int = MAX_LIST) -> tuple[Any, bool]:
    """Cap every list in a result at ``limit`` items; report whether anything was cut."""
    if isinstance(value, list):
        cut = len(value) > limit
        items = []
        for v in value[:limit]:
            capped, c = _cap_lists(v, limit)
            items.append(capped)
            cut = cut or c
        return items, cut
    if isinstance(value, dict):
        out: dict[str, Any] = {}
        cut = False
        for k, v in value.items():
            out[k], c = _cap_lists(v, limit)
            cut = cut or c
        return out, cut
    return value, False


def diff(
    sandbox: Sandbox, path_a: str, path_b: str, fail_on: list[str] | None = None
) -> dict[str, Any]:
    """Compare two lineage graphs. Read only; ``failed`` mirrors the CLI's exit code 1."""
    from noesis_lineage.diff import dialect_warning, diff_graphs, matched_conditions

    modes = list(fail_on or [])
    bad = sorted(set(modes) - FAIL_ON)
    if bad:
        raise ToolError(f"fail_on must be any of {', '.join(sorted(FAIL_ON))}")
    graph_a = load_graph(sandbox, path_a)
    graph_b = load_graph(sandbox, path_b)
    result = diff_graphs(graph_a, graph_b)
    matched = matched_conditions(result, graph_a, graph_b, modes)
    capped, truncated = _cap_lists(result)
    capped["truncated"] = truncated
    capped["warning"] = dialect_warning(graph_a, graph_b)
    capped["failOnMatched"] = matched
    capped["failed"] = bool(matched)
    return _clip_dict(capped)


def merge(sandbox: Sandbox, inputs: list[dict[str, str]], output: str) -> dict[str, Any]:
    """Merge graphs into one written to ``output`` (a lineage file or a new .json file)."""
    from noesis_lineage.analysis import AnalysisInputError, to_json
    from noesis_lineage.merge import merge_graphs

    if not inputs:
        raise ToolError("inputs needs at least one {path, alias} entry")
    if len(inputs) > MAX_MERGE_INPUTS:
        raise ToolError(f"at most {MAX_MERGE_INPUTS} inputs can be merged")
    pairs: list[tuple[dict[str, Any], str]] = []
    for item in inputs:
        if not isinstance(item, dict) or set(item) != {"path", "alias"}:
            raise ToolError("each input must be an object with exactly 'path' and 'alias'")
        pairs.append((load_graph(sandbox, str(item["path"])), str(item["alias"])))
    out = sandbox.resolve(output)
    if out.suffix.lower() != ".json":
        raise ToolError("output must end in .json")
    _writable(out, kind="json")
    for item in inputs:  # never write over one of the inputs' own source of truth silently
        if sandbox.resolve(str(item["path"])) == out:
            raise ToolError("output must differ from every input")
    try:
        merged = merge_graphs(pairs)
    except AnalysisInputError as exc:
        raise ToolError(str(exc)[:MAX_TEXT]) from None
    except GraphValidationError as exc:
        raise ToolError(
            f"the merged graph failed validation: {'; '.join(exc.errors[:5])}"
        ) from None
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(to_json(merged).encode("utf-8"))
    nodes: list[dict[str, Any]] = merged["nodes"]
    return _clip_dict(
        {
            "output": str(out),
            "inputs": len(pairs),
            "nodes": len(nodes),
            "unresolvedExternal": sum(1 for n in nodes if n["type"] == "external"),
            "edges": len(merged["edges"]),
            "sources": merged["meta"].get("sources", [])[:MAX_MERGE_INPUTS],
            "uploaded": False,
        }
    )


def unused(
    sandbox: Sandbox,
    path: str,
    categories: list[str] | None = None,
    limit: int = 100,
) -> dict[str, Any]:
    """Objects nothing in the database references, plus broken references. Read only."""
    from noesis_lineage.unused import find_unused

    wanted = set(categories or [])
    if wanted - UNUSED_CATEGORIES:
        raise ToolError(f"categories must be any of {', '.join(sorted(UNUSED_CATEGORIES))}")
    limit = max(1, min(limit, MAX_UNUSED))
    report = find_unused(load_graph(sandbox, path))
    items: list[dict[str, Any]] = [
        i for i in report["items"] if not wanted or i["category"] in wanted
    ]
    return _clip_dict(
        {
            "summary": report["summary"],
            "items": items[:limit],
            "matched": len(items),
            "truncated": len(items) > limit,
        }
    )


def scan_files(
    sandbox: Sandbox,
    dir: str,
    dialect: str,
    output: str = "lineage.json",
    include_sql: bool = False,
) -> dict[str, Any]:
    """Build lineage.json from the .sql files under a folder. No database, no network."""
    from noesis_lineage.catalog.source import CatalogError
    from noesis_lineage.scan import write_graph
    from noesis_lineage.scanfiles import scan_files as run_scan_files

    if dialect not in FILE_DIALECTS:
        raise ToolError(f"dialect must be one of {', '.join(sorted(FILE_DIALECTS))}")
    root = sandbox.root if dir.strip() in (".", "./") else sandbox.resolve(dir)
    if not root.is_dir():
        raise ToolError(f"{dir} is not a folder")
    count = 0
    for _, dirnames, filenames in os.walk(root, followlinks=False):
        dirnames[:] = [d for d in dirnames if not d.startswith(".")]
        count += sum(1 for f in filenames if f.lower().endswith(".sql"))
        if count > MAX_SQL_FILES:
            raise ToolError(f"more than {MAX_SQL_FILES} .sql files; scan a smaller folder")
    if count == 0:
        raise ToolError(f"no .sql files found under {dir}")
    out = sandbox.resolve(output)
    if out.suffix.lower() != ".json":
        raise ToolError("output must end in .json")
    _writable(out, kind="json")
    try:
        result = run_scan_files(root, dialect=dialect, include_sql=include_sql)
    except (CatalogError, GraphValidationError) as exc:
        detail = "; ".join(exc.errors[:5]) if isinstance(exc, GraphValidationError) else str(exc)
        raise ToolError(f"scan failed: {detail}"[:MAX_TEXT]) from None
    out.parent.mkdir(parents=True, exist_ok=True)
    write_graph(result, out)
    return _clip_dict(
        {
            "output": str(out),
            "files": count,
            "nodes": len(result.graph["nodes"]),
            "edges": len(result.graph["edges"]),
            "parseSummary": result.graph["meta"]["parseSummary"],
            "warnings": result.warnings[:20],
            "uploaded": False,
        }
    )


def _env(name: str) -> str | None:
    value = os.environ.get(name)
    return value if value else None


def scan(
    sandbox: Sandbox,
    *,
    output: str = "lineage.json",
    schemas: list[str] | None = None,
    include_sql: bool = False,
) -> dict[str, Any]:
    """Read-only catalog scan of the database configured in the server's env.

    Disabled unless NOESIS_LINEAGE_MCP_ALLOW_SCAN=1. Host, port, database, auth, user, password
    and TLS settings all come from the environment, never from the model.
    """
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

    dialect = _env("NOESIS_LINEAGE_SCAN_DIALECT") or "tsql"
    server = _env("NOESIS_LINEAGE_SCAN_SERVER")
    database = _env("NOESIS_LINEAGE_SCAN_DATABASE")
    if not server or not database:
        raise ToolError(
            "set NOESIS_LINEAGE_SCAN_SERVER and NOESIS_LINEAGE_SCAN_DATABASE in the MCP "
            "server's env (connection details are never taken from tool arguments)"
        )
    out = sandbox.resolve(output)
    if out.suffix.lower() != ".json":
        raise ToolError("output must end in .json")
    _writable(out, kind="json")

    source: CatalogSource
    if dialect == "postgres":
        pg_user = _env("NOESIS_PG_USER")
        password = os.environ.get("NOESIS_PG_PASSWORD")
        if not pg_user or password is None:
            raise ToolError("set NOESIS_PG_USER and NOESIS_PG_PASSWORD in the MCP server's env")
        sslmode = _env("NOESIS_PG_SSLMODE") or "require"  # verified TLS by default
        if sslmode not in ("disable", "prefer", "require"):
            raise ToolError("NOESIS_PG_SSLMODE must be disable, prefer or require")
        try:
            port = int(_env("NOESIS_LINEAGE_SCAN_PORT") or "5432")
        except ValueError:
            raise ToolError("NOESIS_LINEAGE_SCAN_PORT must be a number") from None
        source = PostgresCatalogSource(
            PgConnectionSettings(
                host=server,
                port=port,
                database=database,
                user=pg_user,
                password=password,
                sslmode=sslmode,
            )
        )
    elif dialect == "tsql":
        auth = _env("NOESIS_LINEAGE_SCAN_AUTH") or "sql"
        if auth not in ("sql", "windows", "entra"):
            raise ToolError("NOESIS_LINEAGE_SCAN_AUTH must be sql, windows or entra")
        ms_user = _env("NOESIS_MSSQL_USER")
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
                trust_server_certificate=_env("NOESIS_LINEAGE_SCAN_TRUST_CERT") == "1",
            )
        )
    else:
        raise ToolError("NOESIS_LINEAGE_SCAN_DIALECT must be tsql or postgres")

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
    out.parent.mkdir(parents=True, exist_ok=True)
    write_graph(result, out)
    return _clip_dict(
        {
            "output": str(out),
            "nodes": len(result.graph["nodes"]),
            "edges": len(result.graph["edges"]),
            "parseSummary": result.graph["meta"]["parseSummary"],
            "warnings": result.warnings[:20],
            "uploaded": False,
        }
    )
