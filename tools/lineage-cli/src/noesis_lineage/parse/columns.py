"""AST-based column-level lineage extraction via sqlglot."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from sqlglot import exp

from noesis_lineage.parse.statements import Parts, dot_parts, table_parts

EXPR_LIMIT = 500
MAX_CTE_DEPTH = 32

KIND_RANK: dict[str, int] = {
    "direct": 1,
    "transform": 2,
    "aggregate": 3,
}


@dataclass(frozen=True, slots=True)
class ColumnOrigin:
    """One upstream column reference inside a statement or CTE."""

    parts: Parts
    column: str
    kind: str  # direct | transform | aggregate
    expression: str | None = None


@dataclass(frozen=True, slots=True)
class ColumnEdgeDraft:
    """Raw column-to-column flow edge before resolving Parts -> NodeId."""

    from_parts: Parts | None  # None means current module itself
    from_col: str
    to_parts: Parts | None  # None means current module itself
    to_col: str
    kind: str  # direct | transform | aggregate
    expression: str | None = None


def _clip_expr(sql: str | None) -> str | None:
    if not sql:
        return None
    cleaned = " ".join(sql.split())
    return cleaned if len(cleaned) <= EXPR_LIMIT else cleaned[: EXPR_LIMIT - 3] + "..."


def _merge_kind(a: str, b: str) -> str:
    return a if KIND_RANK.get(a, 1) >= KIND_RANK.get(b, 1) else b


def _ident(node: object) -> str | None:
    if isinstance(node, exp.Identifier):
        if node.args.get("global_"):
            return "##" + str(node.this)
        if node.args.get("temporary"):
            return "#" + str(node.this)
        return str(node.this)
    if isinstance(node, str):
        return node
    return None


def _alias_name(tbl: exp.Table) -> str | None:
    alias = tbl.args.get("alias")
    if isinstance(alias, exp.TableAlias):
        return _ident(alias.this)
    return None


def _is_temp(parts: Parts) -> bool:
    return len(parts) == 1 and parts[0][:1] in {"#", "@"}


def _lookup_catalog_cols(
    parts: Parts,
    known_columns: Mapping[tuple[str, str], Sequence[str]] | None,
) -> list[str]:
    if not known_columns or len(parts) < 1:
        return []
    name = parts[-1].lower()
    if len(parts) >= 2 and parts[-2]:
        key = (parts[-2].lower(), name)
        if key in known_columns:
            return list(known_columns[key])
    # Fall back to unique table name match across schemas.
    hits = [cols for (schema, tbl), cols in known_columns.items() if tbl == name]
    return list(hits[0]) if len(hits) == 1 else []


def _classify_expr(expr: exp.Expr) -> str:
    # Unwrap simple alias
    inner = expr.this if isinstance(expr, exp.Alias) else expr
    if isinstance(inner, exp.Column):
        return "direct"
    if any(True for _ in inner.find_all(exp.AggFunc)):
        return "aggregate"
    if any(True for _ in inner.find_all(exp.Window)):
        return "aggregate"
    return "transform"


def _outer_columns(expr: exp.Expr) -> list[exp.Column]:
    """Collect Column nodes in ``expr`` without descending into nested Select subqueries."""
    out: list[exp.Column] = []
    stack: list[exp.Expr] = [expr]
    while stack:
        cur = stack.pop()
        if isinstance(cur, exp.Column):
            out.append(cur)
            continue
        if isinstance(cur, (exp.Select, exp.Union, exp.Subquery)) and cur is not expr:
            continue
        for child in cur.iter_expressions():
            stack.append(child)
    return out


def _projection_name(expr: exp.Expr) -> str | None:
    if isinstance(expr, exp.Alias):
        alias = expr.alias
        return alias or None
    if isinstance(expr, exp.Column):
        return expr.name or None
    if isinstance(expr, exp.Dot):
        parts = dot_parts(expr)
        return parts[-1] if parts else None
    return expr.alias or None


class _ColumnTracer:
    def __init__(
        self,
        *,
        dialect: str,
        known_columns: Mapping[tuple[str, str], Sequence[str]] | None,
        temp_scopes: dict[str, dict[str, list[ColumnOrigin]]],
    ) -> None:
        self.dialect = dialect
        self.known_columns = known_columns
        self.temp_scopes = temp_scopes
        # Scope entries map relation alias (lower) ->
        #   tuple("table", Parts) | tuple("derived", dict[col_lower, list[ColumnOrigin]])
        self.ctes: dict[str, dict[str, list[ColumnOrigin]]] = {}

    def _source_key(self, parts: Parts) -> tuple[str, object]:
        if len(parts) == 1:
            low = parts[0].lower()
            if low in self.ctes:
                return ("derived", self.ctes[low])
            if _is_temp(parts) and low in self.temp_scopes:
                return ("derived", self.temp_scopes[low])
        return ("table", parts)

    def _collect_ctes(self, node: exp.Expr) -> None:
        with_clause = node.args.get("with_")
        if not isinstance(with_clause, exp.With):
            return
        for cte in with_clause.expressions:
            if not isinstance(cte, exp.CTE):
                continue
            alias = cte.alias
            if not alias or not isinstance(cte.this, exp.Expr):
                continue
            col_map = self.trace_query_columns(cte.this)
            cte_alias = cte.args.get("alias")
            explicit_cols = (
                [n for e in cte_alias.columns if (n := _ident(e)) is not None]
                if isinstance(cte_alias, exp.TableAlias)
                else []
            )
            if explicit_cols:
                remapped: dict[str, list[ColumnOrigin]] = {}
                keys = list(col_map.keys())
                for idx, cname in enumerate(explicit_cols):
                    if idx < len(keys):
                        remapped[cname.lower()] = col_map[keys[idx]]
                self.ctes[alias.lower()] = remapped
            else:
                self.ctes[alias.lower()] = col_map

    def _build_from_scope(
        self, owner: exp.Expr
    ) -> list[tuple[str, tuple[str, object]]]:
        """Return ordered ``[(alias_lower, source_desc), ...]`` for direct sources of ``owner``."""
        sources: list[tuple[str, tuple[str, object]]] = []

        def add_source(node: exp.Expr) -> None:
            if isinstance(node, exp.Table):
                parts = table_parts(node)
                if parts is None:
                    return
                alias = (_alias_name(node) or parts[-1]).lower()
                sources.append((alias, self._source_key(parts)))
                for j in node.args.get("joins") or []:
                    if isinstance(j, exp.Join) and isinstance(j.this, exp.Expr):
                        add_source(j.this)
            elif isinstance(node, exp.Subquery):
                sub_cols = self.trace_query_columns(node.this)
                sub_alias = node.args.get("alias")
                alias_ident = (
                    _ident(sub_alias.this) if isinstance(sub_alias, exp.TableAlias) else None
                )
                alias = (alias_ident or node.alias or "__subquery").lower()
                sources.append((alias, ("derived", sub_cols)))
                for j in node.args.get("joins") or []:
                    if isinstance(j, exp.Join) and isinstance(j.this, exp.Expr):
                        add_source(j.this)

        for key in ("from_", "from", "using"):
            arg = owner.args.get(key)
            if isinstance(arg, exp.From):
                add_source(arg.this)
            elif isinstance(arg, exp.Expr):
                add_source(arg)
        for join in owner.args.get("joins") or []:
            if isinstance(join, exp.Join) and isinstance(join.this, exp.Expr):
                add_source(join.this)
                # Also allow nested joins inside subtrees
        from_arg = owner.args.get("from_")
        if isinstance(from_arg, exp.From):
            for join in from_arg.args.get("joins") or []:
                if isinstance(join, exp.Join) and isinstance(join.this, exp.Expr):
                    add_source(join.this)
        return sources

    def _resolve_col_expr(
        self,
        expr: exp.Expr,
        scope_map: dict[str, tuple[str, object]],
        ordered_sources: list[tuple[str, tuple[str, object]]],
    ) -> list[ColumnOrigin]:
        kind = _classify_expr(expr)
        inner = expr.this if isinstance(expr, exp.Alias) else expr
        expr_sql = None if kind == "direct" else _clip_expr(inner.sql(dialect=self.dialect))
        cols = _outer_columns(inner)

        # Also harvest correlated references from nested scalar subqueries if any.
        nested_origins: list[ColumnOrigin] = []
        for sub in inner.find_all(exp.Select):
            sub_cols = self.trace_query_columns(sub)
            for sub_origins in sub_cols.values():
                for orig in sub_origins:
                    nested_origins.append(
                        ColumnOrigin(
                            parts=orig.parts,
                            column=orig.column,
                            kind=_merge_kind(kind, orig.kind),
                            expression=expr_sql or orig.expression,
                        )
                    )

        origins: list[ColumnOrigin] = []
        sole = ordered_sources[0][1] if len(ordered_sources) == 1 else None
        for col in cols:
            cname = col.name
            if not cname:
                continue
            qual = _ident(col.args.get("table"))
            target_desc = scope_map.get(qual.lower()) if qual else sole
            if target_desc is None and qual is None:
                # Try matching column across derived/catalog sources when unqualified
                matches: list[tuple[str, object]] = []
                for _, desc in ordered_sources:
                    kind_src, payload = desc
                    if kind_src == "derived" and cname.lower() in payload:  # type: ignore[operator]
                        matches.append(desc)
                    elif kind_src == "table":
                        cat_cols = _lookup_catalog_cols(payload, self.known_columns)  # type: ignore[arg-type]
                        if any(c.lower() == cname.lower() for c in cat_cols):
                            matches.append(desc)
                if len(matches) == 1:
                    target_desc = matches[0]
            if target_desc is None:
                continue
            src_type, payload = target_desc
            if src_type == "derived":
                derived_map: dict[str, list[ColumnOrigin]] = payload  # type: ignore[assignment]
                upstream = derived_map.get(cname.lower(), [])
                for u in upstream:
                    origins.append(
                        ColumnOrigin(
                            parts=u.parts,
                            column=u.column,
                            kind=_merge_kind(kind, u.kind),
                            expression=expr_sql if kind != "direct" else u.expression,
                        )
                    )
            else:
                parts: Parts = payload  # type: ignore[assignment]
                origins.append(
                    ColumnOrigin(
                        parts=parts,
                        column=cname,
                        kind=kind,
                        expression=expr_sql,
                    )
                )
        origins.extend(nested_origins)
        return origins

    def _expand_star(
        self,
        star: exp.Star,
        parent_table: str | None,
        scope_map: dict[str, tuple[str, object]],
        ordered_sources: list[tuple[str, tuple[str, object]]],
    ) -> list[tuple[str, list[ColumnOrigin]]]:
        targets = (
            [scope_map[parent_table.lower()]]
            if parent_table and parent_table.lower() in scope_map
            else [desc for _, desc in ordered_sources]
        )
        expanded: list[tuple[str, list[ColumnOrigin]]] = []
        for src_type, payload in targets:
            if src_type == "derived":
                derived_map: dict[str, list[ColumnOrigin]] = payload  # type: ignore[assignment]
                for col_key, col_origins in derived_map.items():
                    cname = col_origins[0].column if col_origins else col_key
                    expanded.append((cname, col_origins))
            else:
                parts: Parts = payload  # type: ignore[assignment]
                for cname in _lookup_catalog_cols(parts, self.known_columns):
                    expanded.append(
                        (cname, [ColumnOrigin(parts=parts, column=cname, kind="direct")])
                    )
        return expanded

    def trace_select_items(self, query: exp.Expr) -> list[tuple[str | None, list[ColumnOrigin]]]:
        """Return ordered ``[(output_col_name_or_None, origins), ...]`` for ``query``."""
        self._collect_ctes(query)
        if isinstance(query, exp.Union):
            left = self.trace_select_items(query.this)
            right = self.trace_select_items(query.expression)
            merged: list[tuple[str | None, list[ColumnOrigin]]] = []
            for idx, (lname, lorigs) in enumerate(left):
                rorigs = right[idx][1] if idx < len(right) else []
                merged.append((lname, [*lorigs, *rorigs]))
            return merged
        if not isinstance(query, exp.Select):
            return []

        ordered = self._build_from_scope(query)
        scope_map = dict(ordered)
        items: list[tuple[str | None, list[ColumnOrigin]]] = []
        for expr in query.expressions:
            if isinstance(expr, exp.Star):
                items.extend(self._expand_star(expr, None, scope_map, ordered))
                continue
            if isinstance(expr, exp.Column) and isinstance(expr.this, exp.Star):
                qual = _ident(expr.args.get("table"))
                items.extend(self._expand_star(expr.this, qual, scope_map, ordered))
                continue
            out_name = _projection_name(expr)
            origs = self._resolve_col_expr(expr, scope_map, ordered)
            items.append((out_name, origs))
        return items

    def trace_query_columns(self, query: exp.Expr) -> dict[str, list[ColumnOrigin]]:
        out: dict[str, list[ColumnOrigin]] = {}
        for name, origs in self.trace_select_items(query):
            if name:
                out.setdefault(name.lower(), []).extend(origs)
        return out

    def extract_statement(
        self,
        tree: exp.Expr,
        *,
        target_self: bool = False,
        target_columns: Sequence[str] | None = None,
    ) -> list[ColumnEdgeDraft]:
        self._collect_ctes(tree)
        edges: list[ColumnEdgeDraft] = []

        if isinstance(tree, (exp.Select, exp.Union)):
            into = tree.args.get("into")
            items = self.trace_select_items(tree)
            if isinstance(into, exp.Into) and isinstance(into.this, exp.Table):
                dst_parts = table_parts(into.this)
                if dst_parts is None:
                    return []
                if _is_temp(dst_parts):
                    tscope = self.temp_scopes.setdefault(dst_parts[0].lower(), {})
                    for col_name, origs in items:
                        if col_name:
                            tscope.setdefault(col_name.lower(), []).extend(origs)
                    return []
                for idx, (col_name, origs) in enumerate(items):
                    dst_col = (
                        target_columns[idx]
                        if target_columns and idx < len(target_columns)
                        else col_name
                    )
                    if not dst_col:
                        continue
                    for orig in origs:
                        edges.append(
                            ColumnEdgeDraft(
                                from_parts=orig.parts,
                                from_col=orig.column,
                                to_parts=dst_parts,
                                to_col=dst_col,
                                kind=orig.kind,
                                expression=orig.expression,
                            )
                        )
                return edges

            if target_self:
                for idx, (col_name, origs) in enumerate(items):
                    dst_col = (
                        target_columns[idx]
                        if target_columns and idx < len(target_columns)
                        else col_name
                    )
                    if not dst_col:
                        continue
                    for orig in origs:
                        edges.append(
                            ColumnEdgeDraft(
                                from_parts=orig.parts,
                                from_col=orig.column,
                                to_parts=None,
                                to_col=dst_col,
                                kind=orig.kind,
                                expression=orig.expression,
                            )
                        )
            return edges

        if isinstance(tree, exp.Insert):
            this = tree.this
            tbl = this.this if isinstance(this, exp.Schema) else this
            if not isinstance(tbl, exp.Table):
                return []
            dst_parts = table_parts(tbl)
            if dst_parts is None:
                return []
            explicit_cols: list[str] = []
            if isinstance(this, exp.Schema):
                explicit_cols = [
                    n for e in this.expressions if (n := _ident(e)) is not None
                ]
            elif not _is_temp(dst_parts):
                explicit_cols = _lookup_catalog_cols(dst_parts, self.known_columns)
            src_query = tree.expression
            if not isinstance(src_query, (exp.Select, exp.Union)):
                return []
            items = self.trace_select_items(src_query)
            if _is_temp(dst_parts):
                tscope = self.temp_scopes.setdefault(dst_parts[0].lower(), {})
                for idx, (col_name, origs) in enumerate(items):
                    dst_col = explicit_cols[idx] if idx < len(explicit_cols) else col_name
                    if dst_col:
                        tscope.setdefault(dst_col.lower(), []).extend(origs)
                return []
            for idx, (col_name, origs) in enumerate(items):
                dst_col = explicit_cols[idx] if idx < len(explicit_cols) else col_name
                if not dst_col:
                    continue
                for orig in origs:
                    edges.append(
                        ColumnEdgeDraft(
                            from_parts=orig.parts,
                            from_col=orig.column,
                            to_parts=dst_parts,
                            to_col=dst_col,
                            kind=orig.kind,
                            expression=orig.expression,
                        )
                    )
            return edges

        if isinstance(tree, exp.Update):
            dst_tbl = tree.this
            if not isinstance(dst_tbl, exp.Table):
                return []
            ordered = self._build_from_scope(tree)
            scope_map = dict(ordered)
            raw_parts = table_parts(dst_tbl)
            if raw_parts is None:
                return []
            # Resolve alias target (`UPDATE u SET col = ... FROM dbo.users AS u`)
            resolved = scope_map.get(raw_parts[0].lower()) if len(raw_parts) == 1 else None
            if resolved and resolved[0] == "table" and isinstance(resolved[1], tuple):
                dst_parts = resolved[1]
            else:
                dst_parts = raw_parts
            if _is_temp(dst_parts):
                return []
            for assign in tree.expressions:
                if not isinstance(assign, exp.EQ) or not isinstance(assign.this, exp.Column):
                    continue
                dst_col = assign.this.name
                if not dst_col or not isinstance(assign.expression, exp.Expr):
                    continue
                origs = self._resolve_col_expr(assign.expression, scope_map, ordered)
                for orig in origs:
                    edges.append(
                        ColumnEdgeDraft(
                            from_parts=orig.parts,
                            from_col=orig.column,
                            to_parts=dst_parts,
                            to_col=dst_col,
                            kind=orig.kind,
                            expression=orig.expression,
                        )
                    )
            return edges

        return []


def extract_column_edges(
    tree: exp.Expr,
    *,
    dialect: str = "tsql",
    target_self: bool = False,
    target_columns: Sequence[str] | None = None,
    known_columns: Mapping[tuple[str, str], Sequence[str]] | None = None,
    temp_scopes: dict[str, dict[str, list[ColumnOrigin]]] | None = None,
) -> list[ColumnEdgeDraft]:
    """Extract column-level flows from one parsed SQL statement."""
    tracer = _ColumnTracer(
        dialect=dialect,
        known_columns=known_columns,
        temp_scopes=temp_scopes if temp_scopes is not None else {},
    )
    return tracer.extract_statement(
        tree,
        target_self=target_self,
        target_columns=target_columns,
    )
