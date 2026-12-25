"""Trigger nodes: which table fires what, and what a trigger body or function sees as its row.

* ``fires`` runs table or view -> trigger. It says that writing the table runs the trigger.
* SQL Server: the body is on the trigger itself. ``inserted`` and ``deleted`` are the parent.
* PostgreSQL: the body is a function, linked by ``calls: trigger -> function``. ``NEW`` and
  ``OLD`` are rows of every table the function is bound to.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field

from noesis_lineage.catalog.source import CatalogData, TriggerRow
from noesis_lineage.parse.module import RowSource
from noesis_lineage.parse.resolve import NodeInfo, Resolver, is_valid_node_id, node_id
from noesis_lineage.parse.triggers import EVENT_ORDER

# One audit function can serve every table; column lineage per table stops being useful there.
MAX_BOUND_TABLES = 50


@dataclass(frozen=True, slots=True)
class TriggerNode:
    row: TriggerRow
    info: NodeInfo
    parent: NodeInfo | None

    def attributes(self) -> dict[str, object]:
        return {
            "timing": self.row.timing,
            "events": [e for e in EVENT_ORDER if e in self.row.events],
            "enabled": self.row.enabled,
        }


@dataclass(slots=True)
class TriggerPlan:
    nodes: list[TriggerNode] = field(default_factory=list)
    # (schema, function) lower case -> what NEW / OLD and transition tables stand for
    rows: dict[tuple[str, str], RowSource] = field(default_factory=dict)
    warnings: list[str] = field(default_factory=list)


def _row_source(bound: Sequence[TriggerRow]) -> RowSource:
    tables = tuple(dict.fromkeys((t.parent_schema, t.parent_name) for t in bound))
    if len(tables) > MAX_BOUND_TABLES:
        return RowSource(too_many=len(tables))
    transition: dict[str, tuple[str, str]] = {}
    ambiguous: set[str] = set()
    for t in bound:
        for alias in (t.old_table, t.new_table):
            if alias is None:
                continue
            parent = (t.parent_schema, t.parent_name)
            if transition.setdefault(alias.lower(), parent) != parent:
                ambiguous.add(alias.lower())
    for alias in ambiguous:
        del transition[alias]
    return RowSource(records=tables, transition=transition)


def plan_triggers(data: CatalogData, resolver: Resolver, selected: Iterable[str]) -> TriggerPlan:
    plan = TriggerPlan()
    wanted = set(selected)
    seen: set[str] = set()
    by_function: dict[tuple[str, str], list[TriggerRow]] = {}
    for t in sorted(data.triggers, key=lambda r: (r.schema.lower(), r.name.lower())):
        if t.function_name is not None:
            key = ((t.function_schema or "").lower(), t.function_name.lower())
            by_function.setdefault(key, []).append(t)
        if wanted and t.schema.lower() not in wanted:
            continue
        nid = node_id(t.schema, t.name)
        if not is_valid_node_id(nid) or nid in seen or resolver.lookup(t.schema, t.name):
            plan.warnings.append(f"trigger {nid} skipped: its name is already used")
            continue
        seen.add(nid)
        parent = resolver.resolve((t.parent_schema, t.parent_name), infer=True)
        plan.nodes.append(TriggerNode(t, NodeInfo(nid, "trigger", t.schema, t.name), parent))
    plan.rows = {key: _row_source(bound) for key, bound in by_function.items()}
    return plan
