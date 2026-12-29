"""Assemble the lineage graph (schema v1) from catalog rows and module analyses."""

from __future__ import annotations

import hashlib
import re
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from noesis_lineage import __version__
from noesis_lineage.catalog.source import (
    CatalogData,
    DependencyRow,
    GraphTooLargeError,
    ModuleRow,
    NodeNote,
)
from noesis_lineage.parse.flow import link_calls
from noesis_lineage.parse.known_columns import KnownColumns
from noesis_lineage.parse.module import (
    Issue,
    ModuleAnalysis,
    RowSource,
    analyze_module,
    analyze_script,
    apply_dependency_fallback,
    merge_overloads,
)
from noesis_lineage.parse.resolve import (
    DEFAULT_DB,
    DEFAULT_SCHEMAS,
    NodeInfo,
    Resolver,
    is_valid_node_id,
    split_object_name,
)
from noesis_lineage.triggers import TriggerNode, plan_triggers
from noesis_lineage.validate import MAX_FOREIGN_KEYS, foreign_key_sort_key, max_items

_ROUTINE_RE = re.compile(
    r"\s*CREATE\s+(?:OR\s+(?:REPLACE|ALTER)\s+)?(?:FUNCTION|PROC(?:EDURE)?)\b", re.I
)
MODULE_TYPES = frozenset({"view", "procedure", "function", "trigger"})
SCHEMA_VERSION = 1
# A parse issue with one of these codes means the module was only partly read.
PER_MODULE_SCHEMA = frozenset({"mysql", "oracle", "snowflake"})
NEW_DIALECTS = PER_MODULE_SCHEMA | {"ansi"}
MAX_KEY_COLUMNS = 64  # LINEAGE_MAX_KEY_COLUMNS in packages/shared
MAX_KEY_NAME = 256
PARTIAL_CODES = frozenset({"truncated", "jinja_unrendered"})


@dataclass(frozen=True, slots=True)
class GraphOptions:
    schemas: Sequence[str] = ()
    include_sql: bool = False
    include_names: bool = False
    row_counts: bool = False
    server_name: str | None = None
    dialect: str = "tsql"
    default_schema: str | None = None  # default: dbo (tsql) or public (postgres)


@dataclass(slots=True)
class GraphResult:
    graph: dict[str, Any]
    warnings: list[str] = field(default_factory=list)


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _issue_dict(issue: Issue) -> dict[str, Any]:
    out: dict[str, Any] = {"code": issue.code, "message": issue.message}
    if issue.line is not None:
        out["line"] = issue.line
    return out


def dependency_target(resolver: Resolver, dep: DependencyRow, database_name: str) -> str | None:
    schema = dep.referenced_schema or "dbo"
    db = dep.referenced_database
    if dep.referenced_server:
        parts = [dep.referenced_server, db or DEFAULT_DB, schema, dep.referenced_name]
    elif db and db.lower() != database_name.lower():
        parts = [db, schema, dep.referenced_name]
    else:
        parts = [schema, dep.referenced_name]
    node = resolver.resolve(parts)
    return node.id if node is not None else None


def _check_size(field: str, count: int) -> None:
    limit = max_items(field)
    if count > limit:
        raise GraphTooLargeError(
            f"The graph has {count} {field}, more than the {limit} a lineage file can hold. "
            "Scan fewer schemas at a time with --schema."
        )


def _trim_column_edges(edges: list[dict[str, Any]], limit: int) -> list[dict[str, Any]]:
    """Keep the most direct edges; those through the longest call chains go first. The hops
    they summarise stay in the graph as separate edges."""
    ranked = sorted(range(len(edges)), key=lambda i: (len(edges[i].get("via", ())), i))
    return [edges[i] for i in sorted(ranked[:limit])]


def drop_invalid_ids(analysis: ModuleAnalysis) -> None:
    """Last line of defence: an id that fails the schema regex never reaches the output."""
    dropped = 0
    for mapping in (analysis.reads, analysis.writes):
        for key in [k for k in mapping if not is_valid_node_id(k)]:
            del mapping[key]
            dropped += 1
    for group in (analysis.calls, analysis.references):
        for key in [k for k in group if not is_valid_node_id(k)]:
            group.discard(key)
            dropped += 1
    for rule in analysis.rules:
        bad = [t for t in rule.tables if not is_valid_node_id(t)]
        rule.tables[:] = [t for t in rule.tables if is_valid_node_id(t)]
        dropped += len(bad)
    kept_col_edges = []
    for ce in analysis.column_edges:
        if (ce.pending is not None or is_valid_node_id(ce.from_node)) and is_valid_node_id(
            ce.to_node
        ):
            kept_col_edges.append(ce)
        else:
            dropped += 1
    analysis.column_edges[:] = kept_col_edges
    if dropped:
        analysis.issues.append(
            Issue("unresolved_reference", f"{dropped} object name(s) could not be represented")
        )
        if analysis.status == "ok":
            analysis.status = "partial"


def _analyze_trigger(
    t: TriggerNode, resolver: Resolver, known_columns: KnownColumns, dialect: str
) -> ModuleAnalysis:
    row = t.row
    if row.function_name is not None:  # PostgreSQL: the body belongs to the function's own node
        out = ModuleAnalysis(t.info.id)
        fn = resolver.resolve((row.function_schema or "", row.function_name))
        if fn is not None and fn.type == "function":
            out.calls.add(fn.id)
        elif row.language is not None:
            message = f"Trigger function language '{row.language}' is not SQL; it was not parsed"
            out.issues.append(Issue("unsupported_language", message))
        else:
            name = ".".join(p for p in (row.function_schema, row.function_name) if p)
            message = f"Object '{name}' was not found in the catalog"
            out.issues.append(Issue("unresolved_reference", message))
    elif row.language is not None:
        out = ModuleAnalysis(t.info.id, status="failed")
        message = f"Trigger body language '{row.language}' is not SQL; it was not parsed"
        out.issues.append(Issue("unsupported_language", message))
    else:
        parent = (row.parent_schema, row.parent_name)
        out = analyze_module(
            ModuleRow(row.schema, row.name, row.definition),
            t.info.id,
            resolver,
            known_columns=known_columns,
            dialect=dialect,
            rows=RowSource(transition={"inserted": parent, "deleted": parent}),
        )
    if t.parent is None:
        name = f"{row.parent_schema}.{row.parent_name}"
        out.issues.append(
            Issue("unresolved_reference", f"Object '{name}' was not found in the catalog")
        )
    if out.issues and out.status == "ok":
        out.status = "partial"
    return out


def _key_fits(columns: Sequence[str]) -> bool:
    """Whether the graph schema can hold this key; one that cannot is left out, not fatal."""
    return 0 < len(columns) <= MAX_KEY_COLUMNS and all(0 < len(c) <= MAX_KEY_NAME for c in columns)


def build_graph(
    data: CatalogData,
    options: GraphOptions,
    *,
    now: datetime | None = None,
    on_progress: Callable[[int, int], None] | None = None,
) -> GraphResult:
    warnings: list[str] = []
    default_schema = options.default_schema or data.default_schema
    if not default_schema:
        default_schema = DEFAULT_SCHEMAS.get(options.dialect, "dbo")
    resolver = Resolver(
        data.objects,
        data.synonyms,
        data.database_name,
        default_schema=default_schema,
        infer_tables=data.input_kind is not None,
    )
    notes = data.notes
    selected = {s.lower() for s in options.schemas}

    columns: dict[tuple[str, str], list[dict[str, Any]]] = {}
    for c in data.columns:
        columns.setdefault((c.schema.lower(), c.table.lower()), []).append(
            {"name": c.name, "dataType": c.data_type, "nullable": c.nullable}
        )
    known_columns = KnownColumns(
        {k: [col["name"] for col in cols] for k, cols in columns.items()}, default_schema
    ).with_synonyms(
        ((s.schema.lower(), s.name.lower()), parts)
        for s in data.synonyms
        if len(parts := split_object_name(s.base_object_name)) <= 2  # same database only
    )
    row_counts = {(r.schema.lower(), r.name.lower()): r.rows for r in data.row_counts}
    modules: dict[tuple[str, str], list[ModuleRow]] = {}
    for m in data.modules:
        modules.setdefault((m.schema.lower(), m.name.lower()), []).append(m)
    if resolver.collisions:
        names = ", ".join(resolver.collisions[:5]) + (
            ", ..." if len(resolver.collisions) > 5 else ""
        )
        warnings.append(
            f"{len(resolver.collisions)} object(s) share a name with another object (different "
            f"kind, or upper/lower case only) and were left out: {names}"
        )

    deps_by_module: dict[tuple[str, str], list[DependencyRow]] = {}
    for d in data.dependencies:
        deps_by_module.setdefault(
            (d.referencing_schema.lower(), d.referencing_name.lower()), []
        ).append(d)

    # Analyse modules first: resolution may add external / synthesised nodes.
    analyses: dict[str, ModuleAnalysis] = {}
    sql_by_id: dict[str, str] = {}
    inferred_at: dict[str, tuple[str, int]] = {}

    def track_inferred(note: NodeNote | None) -> None:
        """Remember where each newly inferred table was first referenced."""
        for nid, line in resolver.inferred.items():
            if nid in inferred_at or note is None or note.file is None:
                continue
            inferred_at[nid] = (note.file, (note.line or 1) + max((line or 1) - 1, 0))

    plan = plan_triggers(data, resolver, selected)
    warnings += data.warnings + plan.warnings
    for t in plan.nodes:
        track_inferred(notes.get((t.row.schema.lower(), t.row.name.lower())))
    total = len(modules) + len(plan.nodes)

    for key in sorted(modules):
        rows = modules[key]
        row = rows[-1]
        info = resolver.lookup(row.schema, row.name)
        if info is None or not (info.type in MODULE_TYPES or key in data.derived):
            continue
        if info.id in analyses:
            warnings.append(f"duplicate module id {info.id} skipped")
            continue
        if data.input_kind is None and options.dialect in PER_MODULE_SCHEMA:
            resolver.set_default_schema(row.schema)  # unqualified names live in the module's schema
            known_columns.set_default_schema(row.schema)
        if len(rows) > 1 and info.type == "view":  # drop a routine of the same name
            rows = [r for r in rows if not _ROUTINE_RE.match(r.definition or "")] or rows[-1:]
        elif data.input_kind is not None:
            rows = rows[-1:]  # files: the last definition replaces the earlier ones
        analysis = merge_overloads(
            [
                analyze_module(
                    r,
                    info.id,
                    resolver,
                    known_columns=known_columns,
                    dialect=options.dialect,
                    rows=plan.rows.get(key),
                )
                for r in rows
            ]
        )
        drop_invalid_ids(analysis)
        dep_ids = [
            target
            for d in deps_by_module.get(key, [])
            if (target := dependency_target(resolver, d, data.database_name)) is not None
        ]
        apply_dependency_fallback(analysis, dep_ids)
        analyses[info.id] = analysis
        track_inferred(notes.get(key))
        texts = [r.definition for r in rows if r.definition is not None]
        if options.include_sql and texts:
            sql_by_id[info.id] = "\n\n".join(texts)
        if on_progress is not None:
            on_progress(len(analyses), total)
    for t in plan.nodes:
        key = (t.row.schema.lower(), t.row.name.lower())
        analysis = _analyze_trigger(t, resolver, known_columns, options.dialect)
        drop_invalid_ids(analysis)
        dep_ids = [
            target
            for d in deps_by_module.get(key, [])
            if (target := dependency_target(resolver, d, data.database_name)) is not None
        ]
        apply_dependency_fallback(analysis, dep_ids)
        analyses[t.info.id] = analysis
        track_inferred(notes.get(key))
        if options.include_sql and t.row.definition is not None:
            sql_by_id[t.info.id] = t.row.definition
        if on_progress is not None:
            on_progress(len(analyses), total)
    resolver.set_default_schema(None)
    known_columns.set_default_schema(default_schema)
    for script in sorted(data.scripts, key=lambda r: (r.schema.lower(), r.name.lower())):
        skey = (script.schema.lower(), script.name.lower())
        info = resolver.lookup(script.schema, script.name)
        if info is None or info.type != "script" or info.id in analyses:
            continue
        analysis = analyze_script(
            script, info.id, resolver, known_columns=known_columns, dialect=options.dialect
        )
        drop_invalid_ids(analysis)
        analyses[info.id] = analysis
        track_inferred(notes.get(skey))

    unfollowed = link_calls(analyses)
    if unfollowed:
        warnings.append(
            f"{unfollowed} module(s) call each other in loops too dense to follow completely; "
            "some column lineage through their parameters is missing"
        )

    # Edges.
    edges: dict[str, dict[str, Any]] = {}
    edge_cols: dict[str, set[str]] = {}

    def add_edge(kind: str, src: str, dst: str, source: str, cols: set[str] | None = None) -> None:
        eid = f"{kind}:{src}->{dst}"
        if eid not in edges:
            edges[eid] = {"id": eid, "from": src, "to": dst, "kind": kind, "source": source}
            edge_cols[eid] = set()
        if cols:
            edge_cols[eid].update(cols)

    for mid, a in analyses.items():
        for ref, cols in a.reads.items():
            add_edge("reads", ref, mid, "parsed", cols)
        for ref, cols in a.writes.items():
            add_edge("writes", mid, ref, "parsed", cols)
        for ref in a.calls:
            add_edge("calls", mid, ref, "parsed")
        for ref in a.references:
            add_edge("references", mid, ref, "dependency")
    for t in plan.nodes:
        if t.parent is not None:
            add_edge("fires", t.parent.id, t.info.id, "catalog")
    for dep in data.dependency_reads:  # dbt depends_on: referenced -> referencing
        ref_node = resolver.lookup(dep.referenced_schema or "", dep.referenced_name)
        by_node = resolver.lookup(dep.referencing_schema, dep.referencing_name)
        if ref_node is not None and by_node is not None and ref_node.id != by_node.id:
            add_edge("reads", ref_node.id, by_node.id, "dependency")
    fk_edges: list[tuple[str, str, set[str]]] = []
    fk_details: dict[str, list[dict[str, Any]]] = {}  # edge id -> every key it stands for
    for fk in data.foreign_keys:
        child = resolver.lookup(fk.parent_schema, fk.parent_table)
        parent = resolver.lookup(fk.ref_schema, fk.ref_table)
        if child is not None and parent is not None:
            fk_edges.append((child.id, parent.id, set(fk.columns)))
            if _key_fits(fk.columns):
                named = 0 < len(fk.name) <= MAX_KEY_NAME
                detail: dict[str, Any] = {"name": fk.name} if named else {}
                detail["columns"] = list(fk.columns)
                if len(fk.ref_columns) == len(fk.columns) and _key_fits(fk.ref_columns):
                    detail["refColumns"] = list(fk.ref_columns)
                fk_details.setdefault(f"fk:{child.id}->{parent.id}", []).append(detail)
    primary_keys = {
        (p.schema.lower(), p.table.lower()): list(p.columns)
        for p in data.primary_keys
        if _key_fits(p.columns)
    }

    # Nodes.
    candidates: dict[str, NodeInfo] = {}
    for info in resolver.local_nodes():
        if info.id in candidates:
            warnings.append(f"duplicate object id {info.id} skipped")
            continue
        candidates[info.id] = info
    for nid, info in resolver.extra_nodes.items():
        candidates.setdefault(nid, info)
    triggers = {t.info.id: t for t in plan.nodes}
    candidates.update({nid: t.info for nid, t in triggers.items()})

    keep: set[str] = set(candidates)
    if selected:
        keep = {nid for nid, i in candidates.items() if i.schema.lower() in selected}
        for e in edges.values():
            keep.add(e["from"])
            keep.add(e["to"])
    for src, dst, cols in fk_edges:
        if src in keep and dst in keep:
            add_edge("fk", src, dst, "catalog", cols)

    nodes: list[dict[str, Any]] = []
    forced: set[str] = set()  # modules given a status without being parsed (dbt, no SQL)
    for nid in sorted(keep):
        info = candidates.get(nid)
        if info is None:
            continue
        node: dict[str, Any] = {
            "id": nid,
            "type": info.type,
            "schema": info.schema,
            "name": info.name,
        }
        lk = (info.schema.lower(), info.name.lower())
        if info.type in {"table", "view"} and lk in columns and info.id in candidates:
            node["columns"] = columns[lk]
        if info.type == "table" and lk in primary_keys:
            node["primaryKey"] = primary_keys[lk]
        if info.type == "table" and options.row_counts and lk in row_counts:
            node["rowCount"] = row_counts[lk]
        note = notes.get(lk)
        parsed = analyses.get(nid)
        issues = [_issue_dict(i) for i in parsed.issues] if parsed is not None else []
        if note is not None:
            issues += [_issue_dict(Issue(c, m, ln)) for c, m, ln in note.issues]
        if info.type in MODULE_TYPES:
            if parsed is not None:
                status = parsed.status
            elif note is not None and note.status is not None:
                status = note.status
                forced.add(nid)
            else:
                status = "partial"
                issues = [
                    {
                        "code": "unsupported_statement",
                        "message": "Not parsed: the object is outside the --schema filter",
                    }
                ]
            if status == "ok" and any(i["code"] in PARTIAL_CODES for i in issues):
                status = "partial"
            node["parseStatus"] = status
            if nid in sql_by_id:
                node["sql"] = sql_by_id[nid]
            if parsed is not None and parsed.parameters and info.type != "view":
                node["parameters"] = [
                    {"name": p.name, **({"dataType": p.data_type} if p.data_type else {})}
                    | {"mode": p.mode}
                    for p in parsed.parameters
                ]
        if issues:
            node["parseIssues"] = issues
        if data.input_kind is not None:
            origin = note.origin if note is not None else None
            if nid in resolver.inferred:
                origin = "inferred"
            if origin is not None:
                node["origin"] = origin
            where = (note.file, note.line or 1) if note is not None and note.file else None
            where = where or inferred_at.get(nid)
            if where is not None:
                node["source"] = {"file": where[0], "line": where[1]}
        if nid in triggers:
            node["trigger"] = triggers[nid].attributes()
        nodes.append(node)

    present = {n["id"] for n in nodes}
    edge_list: list[dict[str, Any]] = []
    for eid in sorted(edges):
        e = edges[eid]
        if e["from"] not in present or e["to"] not in present:
            continue
        if edge_cols[eid]:
            e = {**e, "columns": sorted(edge_cols[eid], key=str.lower)}
            e = {k: e[k] for k in ("id", "from", "to", "kind", "columns", "source")}
        if eid in fk_details:
            details = sorted(fk_details[eid], key=foreign_key_sort_key)
            e = {**e, "foreignKeys": details[:MAX_FOREIGN_KEYS]}
        edge_list.append(e)

    kind_rank = {"direct": 1, "transform": 2, "aggregate": 3}
    col_edge_map: dict[tuple[Any, ...], dict[str, Any]] = {}
    for mid in sorted(analyses):
        if mid not in present:
            continue
        for ce in analyses[mid].column_edges:
            if ce.from_node not in present or ce.to_node not in present:
                continue
            ce_key = (
                ce.from_node,
                ce.from_col.lower(),
                ce.to_node,
                ce.to_col.lower(),
                ce.from_role,
                ce.to_role,
                ce.via,
            )
            existing = col_edge_map.get(ce_key)
            if existing is None:
                entry: dict[str, Any] = {
                    "fromNode": ce.from_node,
                    "fromColumn": ce.from_col,
                    "toNode": ce.to_node,
                    "toColumn": ce.to_col,
                    "kind": ce.kind,
                }
                if ce.expression:
                    entry["expression"] = ce.expression
                if ce.from_role != "column":
                    entry["fromRole"] = ce.from_role
                if ce.to_role != "column":
                    entry["toRole"] = ce.to_role
                if ce.via:
                    entry["via"] = list(ce.via)
                col_edge_map[ce_key] = entry
            elif kind_rank.get(ce.kind, 1) > kind_rank.get(existing["kind"], 1):
                existing["kind"] = ce.kind
                if ce.expression:
                    existing["expression"] = ce.expression
    column_edges = [
        col_edge_map[k] for k in sorted(col_edge_map, key=lambda x: (x[2], x[3], x[0], x[1], x[4:]))
    ]
    _check_size("nodes", len(nodes))
    _check_size("edges", len(edge_list))
    column_limit = max_items("columnEdges")
    if len(column_edges) > column_limit:
        warnings.append(
            f"{len(column_edges) - column_limit} of {len(column_edges)} column edges were left out "
            "(the longest call chains first); scan fewer schemas with --schema to keep them all"
        )
        column_edges = _trim_column_edges(column_edges, column_limit)

    rules: list[dict[str, Any]] = []
    for mid in sorted(analyses):
        if mid not in present:
            continue
        for r in analyses[mid].rules:
            rules.append(
                {
                    "nodeId": mid,
                    "kind": r.kind,
                    "sql": r.sql,
                    "tables": [t for t in r.tables if t in present],
                    "columns": r.columns,
                    "statementIndex": r.statement_index,
                }
            )

    counts = {"tables": 0, "views": 0, "procedures": 0, "functions": 0}
    plural = {
        "table": "tables",
        "view": "views",
        "procedure": "procedures",
        "function": "functions",
        "trigger": "triggers",
    }
    if triggers:  # absent rather than 0, so graphs without triggers read in older versions
        counts["triggers"] = 0
    summary = {"ok": 0, "partial": 0, "failed": 0}
    for n in nodes:
        if n["type"] in plural:
            counts[plural[n["type"]]] += 1
        if "parseStatus" in n and (n["id"] in analyses or n["id"] in forced):
            summary[n["parseStatus"]] += 1

    stamp = (now or datetime.now(UTC)).astimezone(UTC).replace(microsecond=0)
    meta: dict[str, Any] = {
        "toolVersion": __version__,
        "scannedAt": stamp.isoformat(),
        "serverVersionHash": _sha256(data.server_version),
        "databaseHash": _sha256(data.database_name.lower()),
    }
    if options.include_names:
        if options.server_name:
            meta["serverName"] = options.server_name
        meta["databaseName"] = data.database_name
    if data.input_kind is not None:
        meta["dialect"] = options.dialect
        meta["inputKind"] = data.input_kind
    elif options.dialect in NEW_DIALECTS:
        meta["dialect"] = options.dialect
    meta["objectCounts"] = counts
    meta["parseSummary"] = summary

    graph: dict[str, Any] = {
        "schemaVersion": SCHEMA_VERSION,
        "meta": meta,
        "nodes": nodes,
        "edges": edge_list,
    }
    if column_edges:
        graph["columnEdges"] = column_edges
    graph["rules"] = rules
    return GraphResult(graph, warnings)
