"""Offline column-level & node-level transitive impact analysis over lineage.json."""

from __future__ import annotations

import json
from collections import deque
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from noesis_lineage.validate import validate_graph


@dataclass(frozen=True, slots=True)
class ImpactHop:
    depth: int
    from_node: str
    from_column: str | None
    to_node: str
    to_column: str | None
    kind: str
    expression: str | None
    direction: str  # "down" | "up"


@dataclass(frozen=True, slots=True)
class ImpactResult:
    start_node: str
    start_column: str | None
    direction: str
    hops: list[ImpactHop]

    def to_dict(self) -> dict[str, Any]:
        return {
            "startNode": self.start_node,
            "startColumn": self.start_column,
            "direction": self.direction,
            "affectedNodes": sorted({h.to_node for h in self.hops}),
            "hops": [
                {
                    "depth": h.depth,
                    "fromNode": h.from_node,
                    "fromColumn": h.from_column,
                    "toNode": h.to_node,
                    "toColumn": h.to_column,
                    "kind": h.kind,
                    "expression": h.expression,
                    "direction": h.direction,
                }
                for h in self.hops
            ],
        }


def resolve_node_id(graph: dict[str, Any], target: str) -> str:
    """Resolve exact node id or case-insensitive ``schema.name`` / ``name`` to canonical node id."""
    nodes: list[dict[str, Any]] = graph.get("nodes", [])
    needle = target.strip().lower()
    for n in nodes:
        if n["id"].lower() == needle:
            return str(n["id"])
    for n in nodes:
        if f"{n['schema']}.{n['name']}".lower() == needle:
            return str(n["id"])
    name_hits = [n["id"] for n in nodes if n["name"].lower() == needle]
    if len(name_hits) == 1:
        return str(name_hits[0])
    if len(name_hits) > 1:
        raise ValueError(
            f"Ambiguous object '{target}'; matches {', '.join(sorted(name_hits)[:5])}"
        )
    raise ValueError(f"Object '{target}' not found in lineage graph")


def _traverse_column_edges(
    col_edges: list[dict[str, Any]],
    start_node: str,
    start_column: str | None,
    direction: str,
    max_depth: int,
) -> list[ImpactHop]:
    adj_down: dict[tuple[str, str], list[dict[str, Any]]] = {}
    adj_up: dict[tuple[str, str], list[dict[str, Any]]] = {}
    cols_for_node: dict[str, set[str]] = {}

    for ce in col_edges:
        fn = ce["fromNode"]
        fc = ce["fromColumn"]
        tn = ce["toNode"]
        tc = ce["toColumn"]
        adj_down.setdefault((fn, fc.lower()), []).append(ce)
        adj_up.setdefault((tn, tc.lower()), []).append(ce)
        cols_for_node.setdefault(fn, set()).add(fc)
        cols_for_node.setdefault(tn, set()).add(tc)

    seeds = (
        [start_column]
        if start_column is not None
        else sorted(cols_for_node.get(start_node, set()), key=str.lower)
    )
    if not seeds:
        return []

    hops: list[ImpactHop] = []
    directions = ["down", "up"] if direction == "both" else [direction]
    for d in directions:
        adj = adj_down if d == "down" else adj_up
        seen: set[tuple[str, str]] = {(start_node, c.lower()) for c in seeds}
        queue: deque[tuple[str, str, int]] = deque((start_node, c, 0) for c in seeds)
        while queue:
            cur_node, cur_col, depth = queue.popleft()
            if depth >= max_depth:
                continue
            for ce in adj.get((cur_node, cur_col.lower()), []):
                next_node = ce["toNode"] if d == "down" else ce["fromNode"]
                next_col = ce["toColumn"] if d == "down" else ce["fromColumn"]
                src_col = ce["fromColumn"] if d == "down" else ce["toColumn"]
                key = (next_node, next_col.lower())
                hops.append(
                    ImpactHop(
                        depth=depth + 1,
                        from_node=cur_node,
                        from_column=src_col,
                        to_node=next_node,
                        to_column=next_col,
                        kind=ce["kind"],
                        expression=ce.get("expression"),
                        direction=d,
                    )
                )
                if key not in seen:
                    seen.add(key)
                    queue.append((next_node, next_col, depth + 1))

    hops.sort(
        key=lambda h: (
            h.direction,
            h.depth,
            h.to_node,
            (h.to_column or "").lower(),
            h.from_node,
        )
    )
    return hops


def _traverse_object_edges(
    graph: dict[str, Any],
    start_node: str,
    direction: str,
    max_depth: int,
) -> list[ImpactHop]:
    out_adj: dict[str, list[dict[str, Any]]] = {}
    in_adj: dict[str, list[dict[str, Any]]] = {}
    for e in graph.get("edges", []):
        out_adj.setdefault(e["from"], []).append(e)
        in_adj.setdefault(e["to"], []).append(e)

    hops: list[ImpactHop] = []
    directions = ["down", "up"] if direction == "both" else [direction]
    for d in directions:
        adj = out_adj if d == "down" else in_adj
        seen: set[str] = {start_node}
        queue: deque[tuple[str, int]] = deque([(start_node, 0)])
        while queue:
            cur, depth = queue.popleft()
            if depth >= max_depth:
                continue
            for e in adj.get(cur, []):
                nxt = e["to"] if d == "down" else e["from"]
                hops.append(
                    ImpactHop(
                        depth=depth + 1,
                        from_node=cur,
                        from_column=None,
                        to_node=nxt,
                        to_column=None,
                        kind=e["kind"],
                        expression=None,
                        direction=d,
                    )
                )
                if nxt not in seen:
                    seen.add(nxt)
                    queue.append((nxt, depth + 1))
    hops.sort(key=lambda h: (h.direction, h.depth, h.to_node, h.from_node))
    return hops


def compute_impact(
    graph: dict[str, Any],
    node: str,
    *,
    column: str | None = None,
    direction: str = "down",
    max_depth: int = 20,
) -> ImpactResult:
    """Compute transitive column (or object fallback) impact from a starting node/column."""
    if direction not in {"down", "up", "both"}:
        raise ValueError("direction must be one of: down, up, both")
    validate_graph(graph)
    node_id = resolve_node_id(graph, node)
    col_edges: list[dict[str, Any]] = graph.get("columnEdges") or []
    hops = _traverse_column_edges(col_edges, node_id, column, direction, max_depth)
    if not hops and column is None:
        hops = _traverse_object_edges(graph, node_id, direction, max_depth)
    return ImpactResult(
        start_node=node_id,
        start_column=column,
        direction=direction,
        hops=hops,
    )


def impact_from_file(
    path: Path,
    node: str,
    *,
    column: str | None = None,
    direction: str = "down",
    max_depth: int = 20,
) -> ImpactResult:
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError(f"{path} is not a valid lineage graph JSON object")
    return compute_impact(
        data,
        node,
        column=column,
        direction=direction,
        max_depth=max_depth,
    )

