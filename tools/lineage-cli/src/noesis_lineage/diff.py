"""``noesis-lineage diff``: compare two lineage graphs (offline, deterministic output).

Identity keys: node ``id``; edge ``id``; column edge ``fromNode|fromColumn|toNode|toColumn``;
rule ``nodeId|kind|sha256(sql)[:16]``. Every array in the result is sorted, so the JSON is
byte-stable. The output contract is ``packages/shared/src/lineage-diff.ts``.
"""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from noesis_lineage.analysis import graph_dialect, sha256_hex

MAX_DEPENDENTS = 50
NODE_FIELDS = ("type", "parseStatus", "columns", "sql", "parameters", "trigger", "primaryKey")
FAIL_ON_MODES = ("removed", "removed-dependents", "parse-regressions", "any")
_STATUS_RANK = {"ok": 0, "partial": 1, "failed": 2}
CODE_REMOVED = "removed_with_dependents"
CODE_PARSE = "new_parse_failure"
CODE_UNRESOLVED = "new_unresolved_reference"

ColumnKey = tuple[str, str, str, str]
RuleKey = tuple[str, str, str]


def _side(graph: dict[str, Any]) -> dict[str, str]:
    meta = graph["meta"]
    return {
        "databaseHash": meta["databaseHash"],
        "scannedAt": meta["scannedAt"],
        "toolVersion": meta["toolVersion"],
    }


def _columns_norm(node: dict[str, Any]) -> list[tuple[str, str, bool]]:
    cols = node.get("columns") or []
    return sorted(
        ((c["name"], c["dataType"], bool(c["nullable"])) for c in cols),
        key=lambda c: (c[0].lower(), c[0], c[1], c[2]),
    )


def changed_fields(a: dict[str, Any], b: dict[str, Any]) -> list[str]:
    """Which of type, parseStatus, columns, sql, parameters differ between two nodes.

    ``columns`` ignores order. ``sql`` counts only when both sides carry it (a scan without
    ``--include-sql`` must not look like every module changed). ``parameters`` keep their order.
    """
    out: list[str] = []
    if a.get("type") != b.get("type"):
        out.append("type")
    if a.get("parseStatus") != b.get("parseStatus"):
        out.append("parseStatus")
    if _columns_norm(a) != _columns_norm(b):
        out.append("columns")
    if "sql" in a and "sql" in b and a["sql"] != b["sql"]:
        out.append("sql")
    if (a.get("parameters") or []) != (b.get("parameters") or []):
        out.append("parameters")
    if a.get("trigger") != b.get("trigger"):
        out.append("trigger")
    # Scans older than 0.4.0 carry no keys, so a key counts only when both sides have one.
    if "primaryKey" in a and "primaryKey" in b and a["primaryKey"] != b["primaryKey"]:
        out.append("primaryKey")
    return out


def _foreign_keys_differ(a: dict[str, Any], b: dict[str, Any]) -> bool:
    """Only when both sides carry the keys; referenced columns likewise."""
    a_keys, b_keys = a.get("foreignKeys"), b.get("foreignKeys")
    if not a_keys or not b_keys:
        return False
    fields = ["name", "columns"]
    if all("refColumns" in fk for fk in [*a_keys, *b_keys]):
        fields.append("refColumns")
    return [[fk.get(f) for f in fields] for fk in a_keys] != [
        [fk.get(f) for f in fields] for fk in b_keys
    ]


def _edge_fields(a: dict[str, Any], b: dict[str, Any]) -> list[str]:
    out: list[str] = []
    if sorted(a.get("columns") or []) != sorted(b.get("columns") or []):
        out.append("columns")
    if a.get("source") != b.get("source"):
        out.append("source")
    if _foreign_keys_differ(a, b):
        out.append("foreignKeys")
    return out


def _col_key(ce: dict[str, Any]) -> ColumnKey:
    return (ce["fromNode"], ce["fromColumn"], ce["toNode"], ce["toColumn"])


def _col_key_dict(k: ColumnKey) -> dict[str, str]:
    return {"fromNode": k[0], "fromColumn": k[1], "toNode": k[2], "toColumn": k[3]}


def _rule_key(rule: dict[str, Any]) -> RuleKey:
    return (rule["nodeId"], rule["kind"], sha256_hex(rule["sql"])[:16])


def _rule_key_dict(k: RuleKey) -> dict[str, str]:
    return {"nodeId": k[0], "kind": k[1], "sqlHash": k[2]}


def _dependents_of_edge(edge: dict[str, Any], target: str) -> str | None:
    """The node that depends on ``target`` through ``edge``, if the edge expresses a dependency.

    Edges follow data flow: ``reads`` runs source -> reader and ``fires`` table -> trigger;
    ``writes``, ``calls``, ``references`` and ``fk`` run dependant -> target.
    """
    if edge["kind"] in {"reads", "fires"}:
        return edge["to"] if edge["from"] == target else None
    return edge["from"] if edge["to"] == target else None


def _referencers(graph: dict[str, Any], target: str, column: str | None) -> set[str]:
    """Nodes that depend on ``target`` (or on one of its columns) in ``graph``."""
    out: set[str] = set()
    needle = column.lower() if column is not None else None
    for e in graph["edges"]:
        dep = _dependents_of_edge(e, target)
        if dep is None:
            continue
        if needle is not None and needle not in {c.lower() for c in e.get("columns") or []}:
            continue
        out.add(dep)
    if needle is not None:
        for ce in graph.get("columnEdges") or []:
            if ce["fromNode"] == target and ce["fromColumn"].lower() == needle:
                out.add(ce["toNode"])
    out.discard(target)
    return out


def _dependents(
    a: dict[str, Any],
    b: dict[str, Any],
    changed_sql: set[str],
    b_ids: set[str],
    target: str,
    column: str | None,
) -> set[str]:
    """Survivors that still reference a removed object or column.

    A node counts when B itself still references the target, or when A did and the node's SQL
    is not known to have changed (an unchanged module cannot have stopped referencing it).
    """
    found = _referencers(b, target, column) | (_referencers(a, target, column) - changed_sql)
    return {n for n in found if n in b_ids}


def dropped_definitions(a: dict[str, Any], b: dict[str, Any]) -> list[str]:
    """Nodes in both graphs that were defined in A and are only inferred (undefined) in B.

    A file scan keeps a table that code still reads when its CREATE is deleted, as an
    ``origin: "inferred"`` node. That is a removed definition, not a surviving object."""
    b_origin = {n["id"]: n.get("origin") for n in b["nodes"]}
    return sorted(
        n["id"]
        for n in a["nodes"]
        if b_origin.get(n["id"]) == "inferred" and n.get("origin") != "inferred"
    )


def diff_graphs(a: dict[str, Any], b: dict[str, Any]) -> dict[str, Any]:
    a_nodes = {n["id"]: n for n in a["nodes"]}
    b_nodes = {n["id"]: n for n in b["nodes"]}
    a_ids, b_ids = set(a_nodes), set(b_nodes)

    added = sorted(b_ids - a_ids)
    removed = sorted(a_ids - b_ids)
    changed: list[dict[str, Any]] = []
    changed_sql: set[str] = set()
    for nid in sorted(a_ids & b_ids):
        fields = changed_fields(a_nodes[nid], b_nodes[nid])
        if fields:
            changed.append({"id": nid, "fields": fields})
        if "sql" in fields:
            changed_sql.add(nid)

    a_edges = {e["id"]: e for e in a["edges"]}
    b_edges = {e["id"]: e for e in b["edges"]}
    edges_changed: list[dict[str, Any]] = []
    for eid in sorted(set(a_edges) & set(b_edges)):
        efields = _edge_fields(a_edges[eid], b_edges[eid])
        if efields:
            edges_changed.append({"id": eid, "fields": efields})

    a_cols = {_col_key(ce) for ce in a.get("columnEdges") or []}
    b_cols = {_col_key(ce) for ce in b.get("columnEdges") or []}
    a_rules = {_rule_key(r) for r in a["rules"]}
    b_rules = {_rule_key(r) for r in b["rules"]}

    findings: list[dict[str, Any]] = []

    # removed_with_dependents: removed objects, then removed columns of surviving nodes.
    for nid in removed:
        if a_nodes[nid]["type"] == "external":
            continue
        deps = _dependents(a, b, changed_sql, b_ids, nid, None)
        if deps:
            findings.append(_finding(CODE_REMOVED, nid, deps))
    for nid in dropped_definitions(a, b):
        deps = _dependents(a, b, changed_sql, b_ids, nid, None)
        if deps:
            findings.append(_finding(CODE_REMOVED, nid, deps))
    for nid in sorted(a_ids & b_ids):
        a_cols_named = {c["name"].lower(): c["name"] for c in a_nodes[nid].get("columns") or []}
        b_col_names = {c["name"].lower() for c in b_nodes[nid].get("columns") or []}
        if not a_cols_named or not b_nodes[nid].get("columns"):
            continue
        for lowered in sorted(set(a_cols_named) - b_col_names):
            name = a_cols_named[lowered]
            col_deps = _dependents(a, b, changed_sql, b_ids, nid, name)
            if col_deps:
                findings.append(_finding(CODE_REMOVED, nid, col_deps, name))

    # new_parse_failure: failed in B, not failed in A (new nodes included).
    for nid in sorted(b_ids):
        if b_nodes[nid].get("parseStatus") != "failed":
            continue
        if nid in a_nodes and a_nodes[nid].get("parseStatus") == "failed":
            continue
        findings.append(_finding(CODE_PARSE, nid, set()))

    # new_unresolved_reference: an external stub that appears in B only.
    for nid in added:
        if b_nodes[nid]["type"] != "external":
            continue
        users: set[str] = set()
        for e in b["edges"]:
            if e["from"] == nid and e["to"] != nid:
                users.add(e["to"])
            elif e["to"] == nid and e["from"] != nid:
                users.add(e["from"])
        findings.append(_finding(CODE_UNRESOLVED, nid, users))

    findings.sort(key=lambda f: (f["code"], f["id"], f.get("column", "")))

    return {
        "diffVersion": 1,
        "a": _side(a),
        "b": _side(b),
        "summary": {
            "nodesAdded": len(added),
            "nodesRemoved": len(removed),
            "nodesChanged": len(changed),
            "edgesAdded": len(set(b_edges) - set(a_edges)),
            "edgesRemoved": len(set(a_edges) - set(b_edges)),
            "edgesChanged": len(edges_changed),
            "columnEdgesAdded": len(b_cols - a_cols),
            "columnEdgesRemoved": len(a_cols - b_cols),
            "rulesAdded": len(b_rules - a_rules),
            "rulesRemoved": len(a_rules - b_rules),
            "findings": len(findings),
        },
        "nodes": {"added": added, "removed": removed, "changed": changed},
        "edges": {
            "added": sorted(set(b_edges) - set(a_edges)),
            "removed": sorted(set(a_edges) - set(b_edges)),
            "changed": edges_changed,
        },
        "columnEdges": {
            "added": [_col_key_dict(k) for k in sorted(b_cols - a_cols)],
            "removed": [_col_key_dict(k) for k in sorted(a_cols - b_cols)],
        },
        "rules": {
            "added": [_rule_key_dict(k) for k in sorted(b_rules - a_rules)],
            "removed": [_rule_key_dict(k) for k in sorted(a_rules - b_rules)],
        },
        "findings": findings,
    }


def _finding(
    code: str, nid: str, dependents: Iterable[str], column: str | None = None
) -> dict[str, Any]:
    out: dict[str, Any] = {"code": code, "id": nid}
    if column is not None:
        out["column"] = column
    out["dependents"] = sorted(dependents)[:MAX_DEPENDENTS]
    return out


def dialect_warning(a: dict[str, Any], b: dict[str, Any]) -> str | None:
    da, db = graph_dialect(a), graph_dialect(b)
    if da == db:
        return None
    return f"warning: the graphs use different dialects ({da} vs {db}); comparing anyway"


def matched_conditions(
    result: dict[str, Any], a: dict[str, Any], b: dict[str, Any], modes: Iterable[str]
) -> list[str]:
    """The ``--fail-on`` modes (in the order given, de-duplicated) that the diff trips."""
    summary = result["summary"]
    codes = {f["code"] for f in result["findings"]}
    a_status = {n["id"]: str(n.get("parseStatus")) for n in a["nodes"]}
    b_status = {n["id"]: str(n.get("parseStatus")) for n in b["nodes"]}
    worse = any(
        _STATUS_RANK.get(b_status[c["id"]], -1) > _STATUS_RANK.get(a_status[c["id"]], -1)
        for c in result["nodes"]["changed"]
        if "parseStatus" in c["fields"]
    )
    checks = {
        "removed": summary["nodesRemoved"] > 0 or bool(dropped_definitions(a, b)),
        "removed-dependents": CODE_REMOVED in codes,
        "parse-regressions": CODE_PARSE in codes or worse,
        "any": any(v for k, v in summary.items() if k != "findings"),
    }
    seen: list[str] = []
    for mode in modes:
        if mode not in seen and checks[mode]:
            seen.append(mode)
    return seen


def _lines(title: str, items: list[str], limit: int = 25) -> list[str]:
    if not items:
        return []
    out = [f"{title} ({len(items)})"]
    out.extend(f"  {i}" for i in items[:limit])
    if len(items) > limit:
        out.append(f"  ... and {len(items) - limit} more")
    return out


def format_human(result: dict[str, Any]) -> str:
    s = result["summary"]
    lines = [
        f"Nodes: +{s['nodesAdded']} -{s['nodesRemoved']} ~{s['nodesChanged']}   "
        f"Edges: +{s['edgesAdded']} -{s['edgesRemoved']} ~{s['edgesChanged']}   "
        f"Column edges: +{s['columnEdgesAdded']} -{s['columnEdgesRemoved']}   "
        f"Rules: +{s['rulesAdded']} -{s['rulesRemoved']}   Findings: {s['findings']}",
    ]
    groups: list[list[str]] = [
        _lines(
            "Findings",
            [
                f"{f['code']}: {f['id']}" + (f".{f['column']}" if "column" in f else "")
                for f in result["findings"]
            ],
        ),
        _lines("Removed nodes", result["nodes"]["removed"]),
        _lines("Added nodes", result["nodes"]["added"]),
        _lines(
            "Changed nodes",
            [f"{c['id']} [{', '.join(c['fields'])}]" for c in result["nodes"]["changed"]],
        ),
        _lines("Removed edges", result["edges"]["removed"]),
        _lines("Added edges", result["edges"]["added"]),
        _lines(
            "Changed edges",
            [f"{c['id']} [{', '.join(c['fields'])}]" for c in result["edges"]["changed"]],
        ),
        _lines("Removed column edges", [_col_text(k) for k in result["columnEdges"]["removed"]]),
        _lines("Added column edges", [_col_text(k) for k in result["columnEdges"]["added"]]),
        _lines("Removed rules", [_rule_text(k) for k in result["rules"]["removed"]]),
        _lines("Added rules", [_rule_text(k) for k in result["rules"]["added"]]),
    ]
    for group in groups:
        if group:
            lines.append("")
            lines.extend(group)
    if not any(v for k, v in s.items() if k != "findings"):
        lines.append("")
        lines.append("No differences.")
    return "\n".join(lines)


def _col_text(k: dict[str, str]) -> str:
    return f"{k['fromNode']}.{k['fromColumn']} -> {k['toNode']}.{k['toColumn']}"


def _rule_text(k: dict[str, str]) -> str:
    return f"{k['nodeId']} {k['kind']} {k['sqlHash']}"
