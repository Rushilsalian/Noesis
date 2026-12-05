"""Validate a graph against the shipped JSON Schema plus the cross-reference checks.

The JSON Schema is generated from ``packages/shared/src/lineage.ts``; the checks it cannot
express (unique ids, edge/rule endpoints, edge id format, parseStatus by node type) mirror the
Zod ``superRefine`` and are repeated here.
"""

from __future__ import annotations

import json
from functools import lru_cache
from importlib import resources
from typing import Any

from jsonschema import Draft202012Validator

MODULE_TYPES = frozenset({"view", "procedure", "function"})
MAX_ERRORS = 20


class GraphValidationError(Exception):
    def __init__(self, errors: list[str]) -> None:
        super().__init__("; ".join(errors[:5]))
        self.errors = errors


@lru_cache(maxsize=1)
def _validator() -> Draft202012Validator:
    text = (
        resources.files("noesis_lineage")
        .joinpath("schema", "lineage-graph.v1.schema.json")
        .read_text(encoding="utf-8")
    )
    schema = json.loads(text)
    Draft202012Validator.check_schema(schema)
    return Draft202012Validator(schema)


def check_references(graph: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    node_ids: set[str] = set()
    node_types: dict[str, str] = {}
    for i, n in enumerate(graph.get("nodes", [])):
        nid = n.get("id")
        if nid in node_ids:
            errors.append(f"nodes[{i}].id: duplicate node id {nid}")
        node_ids.add(nid)
        node_types[nid] = n.get("type", "")
        is_module = n.get("type") in MODULE_TYPES
        has_status = "parseStatus" in n
        if is_module and not has_status:
            errors.append(f"nodes[{i}].parseStatus: required for view, procedure and function")
        if not is_module and has_status:
            errors.append(f"nodes[{i}].parseStatus: must be absent for table and external")
    edge_ids: set[str] = set()
    for i, e in enumerate(graph.get("edges", [])):
        eid = e.get("id")
        if eid in edge_ids:
            errors.append(f"edges[{i}].id: duplicate edge id")
        edge_ids.add(eid)
        if eid != f"{e.get('kind')}:{e.get('from')}->{e.get('to')}":
            errors.append(f"edges[{i}].id: must be <kind>:<from>-><to>")
        for end in ("from", "to"):
            if e.get(end) not in node_ids:
                errors.append(f"edges[{i}].{end}: unknown node id")
    for i, r in enumerate(graph.get("rules", [])):
        if r.get("nodeId") not in node_ids:
            errors.append(f"rules[{i}].nodeId: unknown node id")
        for j, t in enumerate(r.get("tables", [])):
            if t not in node_ids:
                errors.append(f"rules[{i}].tables[{j}]: unknown node id")
    for i, ce in enumerate(graph.get("columnEdges", []) or []):
        for end in ("fromNode", "toNode"):
            if ce.get(end) not in node_ids:
                errors.append(f"columnEdges[{i}].{end}: unknown node id")
    return errors


def validate_graph(graph: dict[str, Any]) -> None:
    errors: list[str] = []
    for err in sorted(_validator().iter_errors(graph), key=lambda e: list(e.absolute_path)):
        path = "/".join(str(p) for p in err.absolute_path) or "(root)"
        errors.append(f"{path}: {err.message[:200]}")
        if len(errors) >= MAX_ERRORS:
            break
    if not errors:
        errors = check_references(graph)[:MAX_ERRORS]
    if errors:
        raise GraphValidationError(errors)
