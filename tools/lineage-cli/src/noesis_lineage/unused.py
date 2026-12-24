"""``noesis-lineage unused``: objects no other database object uses, plus broken references.

Everything here is derived from the graph only. A hit means "not referenced by database code;
apps may still use it": callers outside the database (applications, jobs, reports) are invisible,
so this tool never claims an object is safe to drop.

How edges count (edges follow data flow, see ``graph.py``):

* ``reads`` runs source -> reader, so a table or view is *read* when it has an outgoing
  ``reads`` edge.
* ``writes`` runs writer -> target; a table or view is *written* when it has an incoming one.
* ``calls`` and ``references`` run caller -> callee; either one in counts as a use.
  ``references`` is the dependency-catalog fallback, so it is treated as a real use.
* ``fk`` runs child -> parent. A table that is the *parent* of a foreign key (incoming ``fk``)
  counts as used, because dropping it would break the constraint. The child side does not
  count. Self edges (recursion, self-referencing keys) are ignored everywhere.

* ``fires`` runs table -> trigger and is never a use of the table; neither is a trigger reading
  the table it is on (``inserted`` / ``deleted``). Such a table is still reported, but with low
  confidence, because writing to it runs code. Triggers are never reported as uncalled.

Categories are mutually exclusive: a table that is written but never read is
``table_write_only``; one that is neither read nor written nor otherwise used is
``table_unread``. The output contract is ``packages/shared/src/lineage-unused.ts``.
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from noesis_lineage.analysis import MODULE_TYPES, AnalysisInputError
from noesis_lineage.parse.resolve import is_valid_node_id, node_id, split_object_name

NOTICE = "not referenced by database code; apps may still use it"
CATEGORIES = (
    "table_unread",
    "table_write_only",
    "view_unread",
    "procedure_uncalled",
    "function_uncalled",
    "broken_reference",
)
_UNRESOLVED_RE = re.compile(r"^Object '(.+)' was not found in the catalog$")
DEFAULT_IGNORE_FILE = ".noesis-lineage-ignore"


def compile_glob(pattern: str) -> re.Pattern[str]:
    """``*`` matches any run of characters and ``?`` one character; everything else is literal
    (node ids contain ``[`` and ``]``, so ``fnmatch`` classes would misfire). Case-insensitive."""
    out: list[str] = []
    for ch in pattern:
        out.append(".*" if ch == "*" else "." if ch == "?" else re.escape(ch))
    return re.compile("".join(out), re.DOTALL | re.IGNORECASE)


def read_ignore_file(path: Path) -> list[re.Pattern[str]]:
    try:
        text = path.read_text(encoding="utf-8-sig")
    except OSError as exc:
        raise AnalysisInputError(f"cannot read ignore file {path}: {exc.strerror or exc}") from None
    patterns: list[re.Pattern[str]] = []
    for raw in text.splitlines():
        line = raw.strip()
        if line and not line.startswith("#"):
            patterns.append(compile_glob(line))
    return patterns


def _missing_id(message: str, default_schema: str) -> str | None:
    match = _UNRESOLVED_RE.match(message)
    if match is None:
        return None
    parts = match.group(1).split(".")
    if len(parts) > 4 or any(not p for p in parts):
        return None
    if len(parts) == 1:
        parts = [default_schema, parts[0]]
    nid = node_id(*parts)
    return nid if is_valid_node_id(nid) else None


def _stub_in_scanned_database(stub_id: str, graph: dict[str, Any]) -> bool:
    """An unresolved stub that points into a database this graph already covers."""
    meta = graph["meta"]
    parts = [p.lower() for p in split_object_name(stub_id)]
    if meta.get("inputKind") == "merge":
        aliases = {str(s["alias"]).lower() for s in meta.get("sources") or []}
        return len(parts) >= 3 and ".".join(parts[:-2]) in aliases
    name = meta.get("databaseName")
    return name is not None and len(parts) == 3 and parts[0] == str(name).lower()


def find_unused(
    graph: dict[str, Any],
    *,
    exclude_schemas: tuple[str, ...] = (),
    ignore: list[re.Pattern[str]] | None = None,
) -> dict[str, Any]:
    nodes = {n["id"]: n for n in graph["nodes"]}
    excluded = {s.lower() for s in exclude_schemas}
    patterns = ignore or []

    reads_out: set[str] = set()
    writes_in: set[str] = set()
    used_in: set[str] = set()  # calls/references in, fk in
    fires = {(e["from"], e["to"]) for e in graph["edges"] if e["kind"] == "fires"}
    triggers_on: dict[str, int] = {}
    for table, trigger in fires:
        if (nodes[trigger].get("trigger") or {}).get("enabled", True):
            triggers_on[table] = triggers_on.get(table, 0) + 1
    for e in graph["edges"]:
        if e["from"] == e["to"]:
            continue
        kind = e["kind"]
        if kind == "fires" or (kind == "reads" and (e["from"], e["to"]) in fires):
            continue
        if kind == "reads":
            reads_out.add(e["from"])
        elif kind == "writes":
            writes_in.add(e["to"])
        else:  # calls, references, fk
            used_in.add(e["to"])

    dynamic = any(
        issue.get("code") == "dynamic_sql"
        for n in graph["nodes"]
        for issue in n.get("parseIssues") or []
    )
    confidence = "low" if dynamic else "high"
    low_note = " Some module builds SQL at run time, so reads and calls may be missed."

    def skip(nid: str) -> bool:
        node = nodes[nid]
        if str(node["schema"]).lower() in excluded:
            return True
        dotted = f"{node['schema']}.{node['name']}"
        return any(p.fullmatch(nid) or p.fullmatch(dotted) for p in patterns)

    items: list[dict[str, Any]] = []

    def add(nid: str, category: str, reason: str, missing: str | None = None) -> None:
        item: dict[str, Any] = {"id": nid, "category": category}
        if missing is not None:
            item["missing"] = missing
        fired = triggers_on.get(nid, 0) if missing is None else 0
        item["confidence"] = "low" if fired else confidence
        fired_note = f"; writing to it runs {fired} trigger(s)" if fired else ""
        item["reason"] = reason + fired_note + (low_note if dynamic else "")
        items.append(item)

    for nid, n in nodes.items():
        if n["type"] not in {"table", "view", "procedure", "function"} or skip(nid):
            continue
        used = nid in used_in
        if n["type"] == "table" and not used and nid not in reads_out:
            if nid in writes_in:
                add(nid, "table_write_only", f"Written but never read; {NOTICE}")
            else:
                add(nid, "table_unread", f"Never read or written; {NOTICE}")
        elif n["type"] == "view" and not (used or nid in reads_out or nid in writes_in):
            add(nid, "view_unread", f"Never read; {NOTICE}")
        elif n["type"] == "procedure" and not used:
            add(nid, "procedure_uncalled", f"Never called; {NOTICE}")
        elif n["type"] == "function" and not (used or nid in reads_out):
            add(nid, "function_uncalled", f"Never called; {NOTICE}")

    default_schema = "public" if graph["meta"].get("dialect") == "postgres" else "dbo"
    broken: dict[tuple[str, str], str] = {}
    for nid, n in nodes.items():
        if n["type"] not in MODULE_TYPES or skip(nid):
            continue
        for issue in n.get("parseIssues") or []:
            if issue.get("code") != "unresolved_reference":
                continue
            missing = _missing_id(str(issue.get("message", "")), default_schema)
            if missing is not None and missing not in nodes:
                broken[(nid, missing)] = (
                    f"References {missing}, which is not in the scanned database"
                )
    for e in graph["edges"]:
        for module, other in ((e["from"], e["to"]), (e["to"], e["from"])):
            if (
                nodes[module]["type"] in MODULE_TYPES
                and nodes[other]["type"] == "external"
                and not skip(module)
                and _stub_in_scanned_database(other, graph)
            ):
                broken[(module, other)] = (
                    f"References {other}, which is in a scanned database but was not found there"
                )
    for (module, missing), reason in broken.items():
        add(module, "broken_reference", reason, missing)

    rank = {c: i for i, c in enumerate(CATEGORIES)}
    items.sort(key=lambda i: (rank[i["category"]], i["id"], i.get("missing", "")))
    by_category = {c: sum(1 for i in items if i["category"] == c) for c in CATEGORIES}
    return {
        "reportVersion": 1,
        "items": items,
        "summary": {
            "total": len(items),
            "byCategory": by_category,
            "high": sum(1 for i in items if i["confidence"] == "high"),
            "low": sum(1 for i in items if i["confidence"] == "low"),
        },
    }


def format_human(report: dict[str, Any]) -> str:
    s = report["summary"]
    lines = [f"{s['total']} finding(s): {s['high']} high confidence, {s['low']} low confidence."]
    for category in CATEGORIES:
        group = [i for i in report["items"] if i["category"] == category]
        if not group:
            continue
        lines.append("")
        lines.append(f"{category} ({len(group)})")
        for i in group:
            suffix = f" -> {i['missing']}" if "missing" in i else ""
            lines.append(f"  {i['id']}{suffix} [{i['confidence']}]")
    lines.append("")
    lines.append(f"These objects are {NOTICE}.")
    return "\n".join(lines)
