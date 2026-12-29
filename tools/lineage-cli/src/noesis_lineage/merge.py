"""``noesis-lineage merge``: combine several lineage graphs into one multi-database graph.

Local ids ``[schema].[name]`` become ``[alias].[schema].[name]``. An alias may hold one dot
(``server.db``), giving a 4-part id. ``external`` stubs created by the scanner for 3- and
4-part references (``[otherdb].[dbo].[t]``, ``[srv].[db].[dbo].[t]``) are replaced by the real
node when their id equals a rewritten id; every other stub stays ``external``.
"""

from __future__ import annotations

import copy
import json
from datetime import datetime
from typing import Any

from noesis_lineage.analysis import AnalysisInputError, graph_dialect, sha256_hex
from noesis_lineage.parse.resolve import node_id, split_object_name
from noesis_lineage.validate import MAX_FOREIGN_KEYS, foreign_key_sort_key, validate_graph

MAX_SOURCES = 64
MAX_ALIAS_LENGTH = 120
_COUNT_KEYS = ("tables", "views", "procedures", "functions")


def parse_alias(alias: str) -> tuple[str, ...]:
    """``salesdb`` -> ``('salesdb',)``; ``srv2.crm`` -> ``('srv2', 'crm')``."""
    if not alias or len(alias) > MAX_ALIAS_LENGTH:
        raise AnalysisInputError(f"alias must be 1-{MAX_ALIAS_LENGTH} characters: {alias!r}")
    parts = tuple(alias.split("."))
    if len(parts) > 2 or any(not p.strip() for p in parts):
        raise AnalysisInputError(
            f"alias {alias!r} must be a name or server.database (at most one dot, no empty part)"
        )
    return parts


def _remap_via(entry: str, id_map: dict[str, str]) -> str:
    node, sep, var = entry.rpartition(":@")
    if sep and node in id_map:
        return f"{id_map[node]}:@{var}"
    return entry


def merge_graphs(inputs: list[tuple[dict[str, Any], str]]) -> dict[str, Any]:
    """Merge ``(graph, alias)`` pairs. Raises :class:`AnalysisInputError` on bad aliases."""
    if not inputs:
        raise AnalysisInputError("merge needs at least one input")
    if len(inputs) > MAX_SOURCES:
        raise AnalysisInputError(f"merge supports at most {MAX_SOURCES} inputs")

    alias_parts: list[tuple[str, ...]] = []
    seen_aliases: dict[str, str] = {}
    for _, alias in inputs:
        parts = parse_alias(alias)
        key = ".".join(parts).lower()
        if key in seen_aliases:
            raise AnalysisInputError(
                f"duplicate alias {alias!r} (already used as {seen_aliases[key]!r}); "
                "aliases are compared case-insensitively"
            )
        seen_aliases[key] = alias
        alias_parts.append(parts)

    # Pass 1: rewrite ids of every non-external node.
    per_input_map: list[dict[str, str]] = []
    real_ids: set[str] = set()
    for (graph, alias), parts in zip(inputs, alias_parts, strict=True):
        id_map: dict[str, str] = {}
        for n in graph["nodes"]:
            if n["type"] == "external":
                continue
            local = split_object_name(n["id"])
            if len(parts) + len(local) > 4:
                raise AnalysisInputError(
                    f"{n['id']} from {alias!r} would need {len(parts) + len(local)} id parts; "
                    "ids allow at most 4 (is the input already merged?)"
                )
            new_id = node_id(*parts, *local)
            id_map[n["id"]] = new_id
            real_ids.add(new_id)
        per_input_map.append(id_map)

    # Pass 2: stubs take the id of the real node they stand for, otherwise they are kept as-is.
    for (graph, _), id_map in zip(inputs, per_input_map, strict=True):
        for n in graph["nodes"]:
            if n["type"] == "external":
                id_map[n["id"]] = n["id"]

    nodes: dict[str, dict[str, Any]] = {}
    edges: dict[str, dict[str, Any]] = {}
    col_edges: dict[tuple[str, str, str, str], dict[str, Any]] = {}
    rules: list[dict[str, Any]] = []

    for (graph, alias_text), parts, id_map in zip(inputs, alias_parts, per_input_map, strict=True):
        for n in graph["nodes"]:
            new_id = id_map[n["id"]]
            if n["type"] == "external":
                if new_id in real_ids or new_id in nodes:
                    continue  # replaced by the real node, or an identical stub already kept
                nodes[new_id] = copy.deepcopy(n)
                continue
            node = copy.deepcopy(n)
            node["id"] = new_id
            if len(parts) == 2:
                node["server"], node["database"] = parts
            else:
                node.pop("server", None)
                node["database"] = alias_text
            nodes[new_id] = node
        for e in graph["edges"]:
            src, dst = id_map[e["from"]], id_map[e["to"]]
            eid = f"{e['kind']}:{src}->{dst}"
            existing = edges.get(eid)
            if existing is None:
                new_edge = {**e, "id": eid, "from": src, "to": dst}
                edges[eid] = new_edge
            elif e.get("columns"):
                union = set(existing.get("columns") or []) | set(e["columns"])
                existing["columns"] = sorted(union, key=lambda c: (c.lower(), c))
            if existing is not None and e.get("foreignKeys"):
                keys: dict[str, dict[str, Any]] = {}
                for fk in [*(existing.get("foreignKeys") or []), *e["foreignKeys"]]:
                    keys.setdefault(json.dumps(fk, sort_keys=True), fk)
                ordered = sorted(keys.values(), key=foreign_key_sort_key)
                existing["foreignKeys"] = ordered[:MAX_FOREIGN_KEYS]
        for ce in graph.get("columnEdges") or []:
            new_ce = {**ce, "fromNode": id_map[ce["fromNode"]], "toNode": id_map[ce["toNode"]]}
            if "via" in new_ce:
                new_ce["via"] = [_remap_via(v, id_map) for v in new_ce["via"]]
            ce_key = (
                new_ce["fromNode"],
                new_ce["fromColumn"],
                new_ce["toNode"],
                new_ce["toColumn"],
            )
            col_edges.setdefault(ce_key, new_ce)
        for r in graph["rules"]:
            tables: list[str] = []
            for t in r["tables"]:
                mapped = id_map[t]
                if mapped not in tables:
                    tables.append(mapped)
            rules.append({**r, "nodeId": id_map[r["nodeId"]], "tables": tables})

    metas = [g["meta"] for g, _ in inputs]
    latest = max(metas, key=lambda m: datetime.fromisoformat(m["scannedAt"]))
    meta: dict[str, Any] = {
        "toolVersion": latest["toolVersion"],  # not the running version: output stays reproducible
        "scannedAt": latest["scannedAt"],
        "serverVersionHash": sha256_hex("\n".join(sorted(m["serverVersionHash"] for m in metas))),
        "databaseHash": sha256_hex("\n".join(sorted(m["databaseHash"] for m in metas))),
        "objectCounts": {k: sum(m["objectCounts"][k] for m in metas) for k in _COUNT_KEYS},
        "parseSummary": {
            k: sum(m["parseSummary"][k] for m in metas) for k in ("ok", "partial", "failed")
        },
    }
    if any("triggers" in m["objectCounts"] for m in metas):
        meta["objectCounts"]["triggers"] = sum(m["objectCounts"].get("triggers", 0) for m in metas)
    dialects = {graph_dialect(g) for g, _ in inputs}
    if len(dialects) == 1:
        meta["dialect"] = dialects.pop()
    meta["inputKind"] = "merge"
    meta["sources"] = [
        {
            "alias": alias,
            "dialect": graph_dialect(g),
            "databaseHash": g["meta"]["databaseHash"],
            "toolVersion": g["meta"]["toolVersion"],
            "scannedAt": g["meta"]["scannedAt"],
            "objectCount": sum(g["meta"]["objectCounts"].values()),
        }
        for g, alias in inputs
    ]

    merged: dict[str, Any] = {
        "schemaVersion": 1,
        "meta": meta,
        "nodes": [nodes[k] for k in sorted(nodes)],
        "edges": [edges[k] for k in sorted(edges)],
    }
    if col_edges:
        merged["columnEdges"] = [
            col_edges[k] for k in sorted(col_edges, key=lambda x: (x[2], x[3], x[0], x[1]))
        ]
    merged["rules"] = sorted(rules, key=lambda r: r["nodeId"])
    validate_graph(merged)
    return merged
