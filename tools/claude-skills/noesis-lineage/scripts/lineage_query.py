#!/usr/bin/env python3
"""Query a Noesis lineage.json offline. Standard library only.

    python lineage_query.py summary lineage.json
    python lineage_query.py find lineage.json orders [--type table] [--limit 25]
    python lineage_query.py node lineage.json sales.orders

Prints JSON on stdout. Impact analysis is deliberately not here: use
`noesis-lineage impact <node> --json`, which owns that traversal.
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

MAX_BYTES = 50 * 1024 * 1024
NODE_TYPES = ("table", "view", "procedure", "function", "trigger", "external")


class QueryError(Exception):
    pass


def load(path: str) -> dict[str, Any]:
    p = Path(path)
    if not p.is_file():
        raise QueryError(f"{path} not found; run `noesis-lineage scan` first")
    if p.stat().st_size > MAX_BYTES:
        raise QueryError(f"{path} is larger than 50 MiB")
    data = json.loads(p.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or data.get("schemaVersion") != 1 or "nodes" not in data:
        raise QueryError(f"{path} is not a lineage graph (schemaVersion 1)")
    return data


def brief(n: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {k: n[k] for k in ("id", "type", "schema", "name") if k in n}
    if "parseStatus" in n:
        out["parseStatus"] = n["parseStatus"]
    return out


def resolve(g: dict[str, Any], target: str) -> str:
    """Same rules as noesis_lineage.impact.resolve_node_id."""
    needle = target.strip().lower()
    nodes = g["nodes"]
    for n in nodes:
        if n["id"].lower() == needle:
            return str(n["id"])
    for n in nodes:
        if f"{n['schema']}.{n['name']}".lower() == needle:
            return str(n["id"])
    hits = sorted(n["id"] for n in nodes if n["name"].lower() == needle)
    if len(hits) == 1:
        return str(hits[0])
    if hits:
        raise QueryError(f"Ambiguous object '{target}'; matches {', '.join(hits[:5])}")
    raise QueryError(f"Object '{target}' not found in lineage graph")


def summary(g: dict[str, Any]) -> dict[str, Any]:
    problems = [
        {**brief(n), "issues": [i["code"] for i in n.get("parseIssues", [])]}
        for n in g["nodes"]
        if n.get("parseStatus") in ("partial", "failed")
    ]
    meta = {k: v for k, v in g.get("meta", {}).items() if k not in ("serverName", "databaseName")}
    return {
        "meta": meta,
        "nodeCounts": dict(Counter(n["type"] for n in g["nodes"])),
        "edgeCounts": dict(Counter(e["kind"] for e in g.get("edges", []))),
        "columnEdgeCount": len(g.get("columnEdges") or []),
        "ruleCount": len(g.get("rules", [])),
        "problemModules": problems[:50],
        "problemModulesTruncated": len(problems) > 50,
    }


def find(g: dict[str, Any], query: str, node_type: str | None, limit: int) -> dict[str, Any]:
    needle = query.strip().lower()
    hits = [
        brief(n)
        for n in g["nodes"]
        if (node_type is None or n["type"] == node_type)
        and (needle in n["id"] or needle in f"{n['schema']}.{n['name']}".lower())
    ]
    return {"matches": hits[:limit], "total": len(hits)}


def node(g: dict[str, Any], target: str) -> dict[str, Any]:
    node_id = resolve(g, target)
    detail = next(n for n in g["nodes"] if n["id"] == node_id)
    col_edges = g.get("columnEdges") or []
    return {
        "node": {k: v for k, v in detail.items() if k != "sql"},
        "incoming": [e for e in g.get("edges", []) if e["to"] == node_id][:200],
        "outgoing": [e for e in g.get("edges", []) if e["from"] == node_id][:200],
        "columnEdgesIn": [e for e in col_edges if e["toNode"] == node_id][:200],
        "columnEdgesOut": [e for e in col_edges if e["fromNode"] == node_id][:200],
        "rules": [r for r in g.get("rules", []) if r["nodeId"] == node_id],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Query a Noesis lineage.json offline.")
    sub = parser.add_subparsers(dest="cmd", required=True)
    p_sum = sub.add_parser("summary")
    p_sum.add_argument("path")
    p_find = sub.add_parser("find")
    p_find.add_argument("path")
    p_find.add_argument("query")
    p_find.add_argument("--type", choices=NODE_TYPES)
    p_find.add_argument("--limit", type=int, default=25)
    p_node = sub.add_parser("node")
    p_node.add_argument("path")
    p_node.add_argument("target")
    args = parser.parse_args(argv)
    try:
        g = load(args.path)
        if args.cmd == "summary":
            out = summary(g)
        elif args.cmd == "find":
            out = find(g, args.query, args.type, max(1, min(args.limit, 100)))
        else:
            out = node(g, args.target)
    except (QueryError, json.JSONDecodeError, UnicodeDecodeError, KeyError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    print(json.dumps(out, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
