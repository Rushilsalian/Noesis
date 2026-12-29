"""Validate a graph against the shipped JSON Schema plus the cross-reference checks.

The JSON Schema is generated from ``packages/shared/src/lineage.ts``; the checks it cannot
express (unique ids, edge/rule endpoints, edge id format, parseStatus by node type) mirror the
Zod ``superRefine`` and are repeated here.
"""

from __future__ import annotations

import json
from functools import lru_cache
from importlib import resources
from typing import Any, cast

from jsonschema import Draft202012Validator
from jsonschema.exceptions import ValidationError

from noesis_lineage.fastcheck import compile_schema

MODULE_TYPES = frozenset({"view", "procedure", "function", "trigger"})
MAX_ERRORS = 20


class GraphValidationError(Exception):
    def __init__(self, errors: list[str]) -> None:
        super().__init__("; ".join(errors[:5]))
        self.errors = errors


@lru_cache(maxsize=1)
def _schema() -> dict[str, Any]:
    text = (
        resources.files("noesis_lineage")
        .joinpath("schema", "lineage-graph.v1.schema.json")
        .read_text(encoding="utf-8")
    )
    schema: dict[str, Any] = json.loads(text)
    return schema


def max_items(field: str) -> int:
    """How many ``nodes``, ``edges`` or ``columnEdges`` a graph may hold."""
    return int(_schema()["properties"][field]["maxItems"])


# LINEAGE_MAX_FOREIGN_KEYS in packages/shared: keys listed on one edge.
MAX_FOREIGN_KEYS = 256


def foreign_key_sort_key(fk: dict[str, Any]) -> tuple[str, list[str], list[str]]:
    return (fk.get("name", ""), fk["columns"], fk.get("refColumns", []))


@lru_cache(maxsize=1)
def _validator() -> Draft202012Validator:
    schema = _schema()
    Draft202012Validator.check_schema(schema)
    return Draft202012Validator(schema)


def _message(err: ValidationError) -> str:
    if err.validator == "maxItems":  # the stock message prints the whole array
        count = len(cast(list[Any], err.instance))
        return f"has {count} items, more than the limit of {err.validator_value}"
    return str(err.message)[:200]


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
            errors.append(
                f"nodes[{i}].parseStatus: required for view, procedure, function and trigger"
            )
        if ("trigger" in n) != (n.get("type") == "trigger"):
            errors.append(f"nodes[{i}].trigger: required for triggers, absent for other nodes")
        if "primaryKey" in n and n.get("type") != "table":
            errors.append(f"nodes[{i}].primaryKey: only allowed on table nodes")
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
        if "foreignKeys" in e and e.get("kind") != "fk":
            errors.append(f"edges[{i}].foreignKeys: only allowed on fk edges")
        for j, fk in enumerate(e.get("foreignKeys", [])):
            if "refColumns" in fk and len(fk["refColumns"]) != len(fk["columns"]):
                errors.append(
                    f"edges[{i}].foreignKeys[{j}].refColumns: must have as many columns as columns"
                )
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
    if not compile_schema(_schema())(graph):
        for err in sorted(_validator().iter_errors(graph), key=lambda e: list(e.absolute_path)):
            path = "/".join(str(p) for p in err.absolute_path) or "(root)"
            errors.append(f"{path}: {_message(err)}")
            if len(errors) >= MAX_ERRORS:
                break
    if not errors:
        errors = check_references(graph)[:MAX_ERRORS]
    if errors:
        raise GraphValidationError(errors)
