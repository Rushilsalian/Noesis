"""AST-based column-level lineage extraction via sqlglot."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Protocol

from sqlglot import exp

from noesis_lineage.parse.known_columns import KnownColumns
from noesis_lineage.parse.statements import Parts, dot_parts, table_parts

EXPR_LIMIT = 500
MAX_CTE_DEPTH = 32

KIND_RANK: dict[str, int] = {
    "direct": 1,
    "transform": 2,
    "aggregate": 3,
}


MAX_VIA = 16


@dataclass(frozen=True, slots=True)
class Src:
    """A resolved edge endpoint (node id based) used by call linking."""

    node: str
    column: str
    role: str  # column | parameter
    kind: str
    via: tuple[str, ...] = ()
    expression: str | None = None
    pending: PendingOut | None = None


@dataclass(frozen=True, slots=True)
class CallArg:
    name: str | None  # named argument (``@p = x``, ``p => x``)
    position: int
    sources: tuple[Src, ...]
    out_var: str | None = None  # variable key receiving an OUTPUT value


@dataclass(frozen=True, slots=True)
class CallSite:
    callee: str  # node id
    args: tuple[CallArg, ...]
    line: int | None = None


@dataclass(frozen=True, slots=True)
class PendingOut:
    """The value an OUT/INOUT parameter of ``site.args[index]``'s callee hands back."""

    site: CallSite
    index: int


@dataclass(frozen=True, slots=True)
class ColumnOrigin:
    """One upstream column reference inside a statement or CTE.

    ``param`` marks a parameter of the current module (``column`` is its name, ``parts`` is
    empty). ``pending`` is an OUT value of a call that is linked after all modules are read."""

    parts: Parts
    column: str
    kind: str  # direct | transform | aggregate
    expression: str | None = None
    param: bool = False
    via: tuple[str, ...] = ()
    pending: PendingOut | None = None


@dataclass(frozen=True, slots=True)
class ParamOut:
    name: str  # as written, including ``@`` in T-SQL
    data_type: str | None
    mode: str  # in | out | inout


@dataclass(frozen=True, slots=True)
class ColumnEdgeOut:
    from_node: str
    from_col: str
    to_node: str
    to_col: str
    kind: str
    expression: str | None = None
    from_role: str = "column"
    to_role: str = "column"
    via: tuple[str, ...] = ()
    pending: PendingOut | None = None


class VarScope(Protocol):
    """Variable bindings of the module being analysed (implemented by ``flow.FlowState``)."""

    def has(self, name: str) -> bool: ...

    def read(self, name: str) -> list[ColumnOrigin]: ...

    def star(self, name: str) -> list[tuple[str, list[ColumnOrigin]]]: ...


@dataclass(frozen=True, slots=True)
class ColumnEdgeDraft:
    """Raw column-to-column flow edge before resolving Parts -> NodeId."""

    from_parts: Parts | None  # None means current module itself
    from_col: str
    to_parts: Parts | None  # None means current module itself
    to_col: str
    kind: str  # direct | transform | aggregate
    expression: str | None = None
    from_param: bool = False
    via: tuple[str, ...] = ()
    pending: PendingOut | None = None


def _edge(orig: ColumnOrigin, to_parts: Parts | None, to_col: str) -> ColumnEdgeDraft:
    internal = orig.param or orig.pending is not None
    return ColumnEdgeDraft(
        from_parts=None if internal else orig.parts,
        from_col=orig.column,
        to_parts=to_parts,
        to_col=to_col,
        kind=orig.kind,
        expression=orig.expression,
        from_param=orig.param,
        via=orig.via,
        pending=orig.pending,
    )


def var_key(node: exp.Expr) -> str | None:
    """Lower-case variable key of a parameter-like node (``@v``, ``:v``), else None."""
    if isinstance(node, exp.Parameter):
        inner = node.this
        if isinstance(inner, exp.Var) and inner.name and not inner.name.startswith("@"):
            return "@" + inner.name.lower()
        return None
    if isinstance(node, exp.Placeholder):
        name = node.this
        if isinstance(name, str) and name and not name.isdigit() and name != "?":
            return name.lower()
    return None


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


def dedupe_origins(origins: Sequence[ColumnOrigin]) -> list[ColumnOrigin]:
    """One origin per upstream column and path, keeping the strongest kind.

    Edges are deduplicated by the same key later, so this loses nothing; without it every
    self-join of a CTE or temp table doubles the list and a chain of them never finishes."""
    if len(origins) < 2:
        return list(origins)
    best: dict[tuple[object, ...], ColumnOrigin] = {}
    for o in origins:
        pending = (id(o.pending.site), o.pending.index) if o.pending is not None else None
        key = (o.parts, o.column.lower(), o.param, o.via, pending)
        cur = best.get(key)
        if cur is None or KIND_RANK.get(o.kind, 1) > KIND_RANK.get(cur.kind, 1):
            best[key] = o
    return list(best.values())


def _classify_expr(expr: exp.Expr) -> str:
    # Unwrap simple alias
    inner = expr.this if isinstance(expr, exp.Alias) else expr
    if isinstance(inner, exp.Column):
        return "direct"
    return "aggregate" if inner.find(exp.AggFunc, exp.Window) is not None else "transform"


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
        scope: VarScope | None = None,
    ) -> None:
        self.scope = scope
        self.all_nested = False
        self.dialect = dialect
        self.known_columns = KnownColumns.of(known_columns)
        self.temp_scopes = temp_scopes
        # Scope entries map relation alias (lower) ->
        #   tuple("table", Parts) | tuple("derived", dict[col_lower, list[ColumnOrigin]])
        self.ctes: dict[str, dict[str, list[ColumnOrigin]]] = {}
        # Each query is traced once: nested queries are reached from every enclosing level, so
        # without this the work doubles with each level. Keys are ids of nodes the statement owns.
        self._items: dict[int, list[tuple[str | None, list[ColumnOrigin]]]] = {}
        self._ctes_done: set[int] = set()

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
        if not isinstance(with_clause, exp.With) or id(with_clause) in self._ctes_done:
            return
        self._ctes_done.add(id(with_clause))
        for cte in with_clause.expressions:
            if not isinstance(cte, exp.CTE):
                continue
            alias = cte.alias
            body = cte.this
            if not alias or not isinstance(body, exp.Expr):
                continue
            cte_alias = cte.args.get("alias")
            explicit = (
                [n for e in cte_alias.columns if (n := _ident(e)) is not None]
                if isinstance(cte_alias, exp.TableAlias)
                else []
            )
            anchor = body
            while isinstance(anchor, exp.Union) and isinstance(anchor.this, exp.Expr):
                anchor = anchor.this
            if anchor is not body:  # a recursive CTE reads its own anchor member
                self.ctes[alias.lower()] = self._cte_columns(anchor, explicit)
            self.ctes[alias.lower()] = self._cte_columns(body, explicit)

    def _cte_columns(
        self, query: exp.Expr, explicit: Sequence[str]
    ) -> dict[str, list[ColumnOrigin]]:
        if not explicit:
            return self.trace_query_columns(query)
        items = self.trace_select_items(query)  # by position: the body may leave columns unnamed
        out: dict[str, list[ColumnOrigin]] = {}
        for name, (_, origins) in zip(explicit, items, strict=False):
            out[name.lower()] = dedupe_origins(origins)
        return out

    def _build_from_scope(self, owner: exp.Expr) -> list[tuple[str, tuple[str, object]]]:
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
        inner = expr.this if isinstance(expr, exp.Alias) else expr
        kind = "direct" if self._is_var(inner) else _classify_expr(expr)
        expr_sql = None if kind == "direct" else _clip_expr(inner.sql(dialect=self.dialect))
        cols = _outer_columns(inner)

        # Also harvest correlated references from nested scalar subqueries if any.
        nested_origins: list[ColumnOrigin] = []
        for sub in () if isinstance(inner, exp.Column) else inner.find_all(exp.Select):
            if self.all_nested:  # flow tracing also keeps unnamed projections (MAX(a))
                sub_groups = [os for _, os in self.trace_select_items(sub)]
            else:
                sub_groups = list(self.trace_query_columns(sub).values())
            for sub_origins in sub_groups:
                for orig in sub_origins:
                    nested_origins.append(
                        ColumnOrigin(
                            parts=orig.parts,
                            column=orig.column,
                            kind=_merge_kind(kind, orig.kind),
                            expression=expr_sql or orig.expression,
                            param=orig.param,
                            via=orig.via,
                            pending=orig.pending,
                        )
                    )
        origins: list[ColumnOrigin] = []
        for vkey in self._outer_var_keys(inner):
            origins.extend(self._var_origins(vkey, kind, expr_sql))
        sole = ordered_sources[0][1] if len(ordered_sources) == 1 else None
        for col in cols:
            cname = col.name
            if not cname:
                continue
            qual = _ident(col.args.get("table"))
            if (
                qual is None
                and self.scope is not None
                and self.scope.has(cname.lower())
                and not self._source_has_column(cname, ordered_sources)
            ):
                origins.extend(self._var_origins(cname.lower(), kind, expr_sql))
                continue
            if qual is not None and qual.lower() not in scope_map and self.scope is not None:
                record_col = f"{qual}.{cname}".lower()  # NEW.col / OLD.col in a trigger function
                if self.scope.has(record_col):
                    origins.extend(self._var_origins(record_col, kind, expr_sql))
                    continue
            target_desc = scope_map.get(qual.lower()) if qual else sole
            if target_desc is None and qual is None:
                # Try matching column across derived/catalog sources when unqualified
                matches: list[tuple[str, object]] = []
                for _, desc in ordered_sources:
                    kind_src, payload = desc
                    known = (
                        self.known_columns.has_column(payload, cname)  # type: ignore[arg-type]
                        if kind_src == "table"
                        else kind_src == "derived" and cname.lower() in payload  # type: ignore[operator]
                    )
                    if known:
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
                            param=u.param,
                            via=u.via,
                            pending=u.pending,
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
        return dedupe_origins(origins)

    def _source_has_column(
        self, cname: str, ordered_sources: list[tuple[str, tuple[str, object]]]
    ) -> bool:
        low = cname.lower()
        for _, (src_type, payload) in ordered_sources:
            if src_type == "derived":
                if low in payload:  # type: ignore[operator]
                    return True
            elif self.known_columns.has_column(payload, low):  # type: ignore[arg-type]
                return True
        return False

    def _is_var(self, node: exp.Expr) -> bool:
        if var_key(node) is not None:
            return True
        return (
            self.scope is not None
            and isinstance(node, exp.Column)
            and not node.args.get("table")
            and bool(node.name)
            and self.scope.has(node.name.lower())
        )

    @staticmethod
    def _outer_var_keys(expr: exp.Expr) -> list[str]:
        """Keys of ``@v`` / ``:v`` references in ``expr`` (not inside nested selects)."""
        out: list[str] = []
        stack: list[exp.Expr] = [expr]
        while stack:
            cur = stack.pop()
            key = var_key(cur)
            if key is not None:
                if key not in out:
                    out.append(key)
                continue
            if isinstance(cur, (exp.Select, exp.Union, exp.Subquery)) and cur is not expr:
                continue
            stack.extend(reversed(list(cur.iter_expressions())))
        return out

    def _var_origins(self, key: str, kind: str, expr_sql: str | None) -> list[ColumnOrigin]:
        if self.scope is None:
            return []
        return [
            ColumnOrigin(
                parts=o.parts,
                column=o.column,
                kind=_merge_kind(kind, o.kind),
                expression=expr_sql if kind != "direct" else o.expression,
                param=o.param,
                via=o.via,
                pending=o.pending,
            )
            for o in self.scope.read(key)
        ]

    def trace_expression(self, expr: exp.Expr) -> list[ColumnOrigin]:
        """Origins of one scalar expression that has no FROM clause of its own."""
        return self._resolve_col_expr(expr, {}, [])

    def trace_assignments(self, query: exp.Expr) -> list[tuple[str, list[ColumnOrigin]]]:
        """``SELECT @v = expr, ... FROM ...`` -> ``[(var key, origins), ...]``."""
        self._collect_ctes(query)
        if not isinstance(query, exp.Select):
            return []
        ordered = self._build_from_scope(query)
        scope_map = dict(ordered)
        out: list[tuple[str, list[ColumnOrigin]]] = []
        for item in query.expressions:
            if isinstance(item, exp.EQ):
                key = var_key(item.this) if isinstance(item.this, exp.Parameter) else None
                if key is not None and isinstance(item.expression, exp.Expr):
                    out.append((key, self._resolve_col_expr(item.expression, scope_map, ordered)))
        return out

    def _expand_star(
        self,
        star: exp.Star,
        parent_table: str | None,
        scope_map: dict[str, tuple[str, object]],
        ordered_sources: list[tuple[str, tuple[str, object]]],
    ) -> list[tuple[str, list[ColumnOrigin]]]:
        if parent_table and parent_table.lower() not in scope_map and self.scope is not None:
            record = self.scope.star(parent_table.lower())
            if record:
                return record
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
                for cname in self.known_columns.names(parts):
                    expanded.append(
                        (cname, [ColumnOrigin(parts=parts, column=cname, kind="direct")])
                    )
        return expanded

    def trace_select_items(self, query: exp.Expr) -> list[tuple[str | None, list[ColumnOrigin]]]:
        """Return ordered ``[(output_col_name_or_None, origins), ...]`` for ``query``."""
        items = self._items.get(id(query))
        if items is None:
            items = self._items[id(query)] = self._trace_select_items(query)
        return items

    def _trace_select_items(self, query: exp.Expr) -> list[tuple[str | None, list[ColumnOrigin]]]:
        self._collect_ctes(query)
        if isinstance(query, exp.Union):
            arms: list[exp.Expr] = []
            cur: object = query
            while isinstance(cur, exp.Union):  # a long UNION ALL is one deep left spine
                self._collect_ctes(cur)
                if isinstance(cur.expression, exp.Expr):
                    arms.append(cur.expression)
                cur = cur.this
            first = self.trace_select_items(cur) if isinstance(cur, exp.Expr) else []
            columns = [(name, list(origins)) for name, origins in first]
            for arm in reversed(arms):
                for (_, merged), (_, origins) in zip(
                    columns, self.trace_select_items(arm), strict=False
                ):
                    merged.extend(origins)
            return [(name, dedupe_origins(origins)) for name, origins in columns]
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
        return {name: dedupe_origins(origs) for name, origs in out.items()}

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
                            low = col_name.lower()
                            tscope[low] = dedupe_origins([*tscope.get(low, ()), *origs])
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
                        edges.append(_edge(orig, dst_parts, dst_col))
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
                        edges.append(_edge(orig, None, dst_col))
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
                explicit_cols = [n for e in this.expressions if (n := _ident(e)) is not None]
            elif not _is_temp(dst_parts):
                explicit_cols = self.known_columns.names(dst_parts)
            src_query = tree.expression
            if isinstance(src_query, exp.Values):
                items = self._values_items(src_query)
            elif isinstance(src_query, (exp.Select, exp.Union)):
                items = self.trace_select_items(src_query)
            else:
                return []
            if _is_temp(dst_parts):
                tscope = self.temp_scopes.setdefault(dst_parts[0].lower(), {})
                for idx, (col_name, origs) in enumerate(items):
                    dst_col = explicit_cols[idx] if idx < len(explicit_cols) else col_name
                    if dst_col:
                        low = dst_col.lower()
                        tscope[low] = dedupe_origins([*tscope.get(low, ()), *origs])
                return []
            for idx, (col_name, origs) in enumerate(items):
                dst_col = explicit_cols[idx] if idx < len(explicit_cols) else col_name
                if not dst_col:
                    continue
                for orig in origs:
                    edges.append(_edge(orig, dst_parts, dst_col))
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
                    edges.append(_edge(orig, dst_parts, dst_col))
            return edges

        if isinstance(tree, exp.Merge):
            return self._merge_edges(tree)

        return []

    def _values_items(self, values: exp.Values) -> list[tuple[str | None, list[ColumnOrigin]]]:
        """Per-position origins of ``VALUES (...)`` rows (only variables carry origins)."""
        merged: list[list[ColumnOrigin]] = []
        for row in values.expressions:
            cells = row.expressions if isinstance(row, exp.Tuple) else [row]
            idx = 0
            for cell in cells:
                groups: list[list[ColumnOrigin]] = [[]]
                if isinstance(cell, exp.Column) and isinstance(cell.this, exp.Star):
                    qual = _ident(cell.args.get("table"))  # VALUES (NEW.*)
                    groups = [o for _, o in self._expand_star(cell.this, qual, {}, [])] or [[]]
                elif isinstance(cell, exp.Expr):
                    groups = [self.trace_expression(cell)]
                for origins in groups:
                    while len(merged) <= idx:
                        merged.append([])
                    merged[idx].extend(origins)
                    idx += 1
        return [(None, origs) for origs in merged]

    def _merge_edges(self, tree: exp.Merge) -> list[ColumnEdgeDraft]:
        target = tree.this
        if not isinstance(target, exp.Table):
            return []
        dst_parts = table_parts(target)
        if dst_parts is None or _is_temp(dst_parts):
            return []
        ordered = self._build_from_scope(tree)
        scope_map = dict(ordered)
        edges: list[ColumnEdgeDraft] = []
        whens = tree.args.get("whens")
        for when in whens.expressions if isinstance(whens, exp.Whens) else []:
            then = when.args.get("then")
            if isinstance(then, exp.Update):
                for assign in then.expressions:
                    if not isinstance(assign, exp.EQ) or not isinstance(assign.this, exp.Column):
                        continue
                    if not assign.this.name or not isinstance(assign.expression, exp.Expr):
                        continue
                    for orig in self._resolve_col_expr(assign.expression, scope_map, ordered):
                        edges.append(_edge(orig, dst_parts, assign.this.name))
            elif isinstance(then, exp.Insert):
                cols = then.this
                vals = then.expression
                if isinstance(cols, exp.Tuple) and isinstance(vals, exp.Tuple):
                    for col, val in zip(cols.expressions, vals.expressions, strict=False):
                        name = col.name if isinstance(col, exp.Column) else None
                        if name and isinstance(val, exp.Expr):
                            for orig in self._resolve_col_expr(val, scope_map, ordered):
                                edges.append(_edge(orig, dst_parts, name))
        return edges


def extract_column_edges(
    tree: exp.Expr,
    *,
    dialect: str = "tsql",
    target_self: bool = False,
    target_columns: Sequence[str] | None = None,
    known_columns: Mapping[tuple[str, str], Sequence[str]] | None = None,
    temp_scopes: dict[str, dict[str, list[ColumnOrigin]]] | None = None,
    scope: VarScope | None = None,
) -> list[ColumnEdgeDraft]:
    """Extract column-level flows from one parsed SQL statement."""
    tracer = _ColumnTracer(
        dialect=dialect,
        known_columns=known_columns,
        temp_scopes=temp_scopes if temp_scopes is not None else {},
        scope=scope,
    )
    return tracer.extract_statement(
        tree,
        target_self=target_self,
        target_columns=target_columns,
    )


def trace_assignments(
    tree: exp.Expr,
    *,
    dialect: str = "tsql",
    known_columns: Mapping[tuple[str, str], Sequence[str]] | None = None,
    temp_scopes: dict[str, dict[str, list[ColumnOrigin]]] | None = None,
    scope: VarScope | None = None,
) -> list[tuple[str, list[ColumnOrigin]]]:
    """``SELECT @v = expr ... FROM`` assignments of a parsed T-SQL select."""
    tracer = _ColumnTracer(
        dialect=dialect,
        known_columns=known_columns,
        temp_scopes=temp_scopes if temp_scopes is not None else {},
        scope=scope,
    )
    tracer.all_nested = True
    return tracer.trace_assignments(tree)


def trace_select(
    tree: exp.Expr,
    *,
    dialect: str = "tsql",
    known_columns: Mapping[tuple[str, str], Sequence[str]] | None = None,
    temp_scopes: dict[str, dict[str, list[ColumnOrigin]]] | None = None,
    scope: VarScope | None = None,
) -> list[tuple[str | None, list[ColumnOrigin]]]:
    """Positional ``(name, origins)`` items of a parsed select (INTO / expression tracing)."""
    tracer = _ColumnTracer(
        dialect=dialect,
        known_columns=known_columns,
        temp_scopes=temp_scopes if temp_scopes is not None else {},
        scope=scope,
    )
    tracer.all_nested = True
    return tracer.trace_select_items(tree)
