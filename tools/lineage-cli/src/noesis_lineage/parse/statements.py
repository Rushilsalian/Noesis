"""Extract table reads/writes, function calls and rules from one parsed DML statement.

Works on raw name parts (tuples of strings); resolution to node ids, temp-table folding and
issue reporting happen in ``module.py``.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import sqlglot
from sqlglot import exp
from sqlglot.errors import SqlglotError

RULE_SQL_LIMIT = 2000
XML_METHODS = frozenset({"nodes", "value", "query", "exist", "modify"})

Parts = tuple[str, ...]


class StatementParseError(Exception):
    """sqlglot could not parse a statement."""


@dataclass(slots=True)
class RuleDraft:
    kind: str  # filter | join | aggregation
    sql: str
    tables: list[Parts]
    columns: list[str]


@dataclass(slots=True)
class StatementInfo:
    reads: dict[Parts, set[str]] = field(default_factory=dict)
    writes: dict[Parts, set[str]] = field(default_factory=dict)
    # parts written by SELECT INTO (may be created at run time)
    into_targets: set[Parts] = field(default_factory=set)
    calls: set[Parts] = field(default_factory=set)
    rules: list[RuleDraft] = field(default_factory=list)


def sqlglot_dialect(dialect: str) -> str:
    """sqlglot's name for ours: ``ansi`` is sqlglot's default dialect."""
    return "" if dialect == "ansi" else dialect


def parse_statement(text: str, *, dialect: str = "tsql") -> exp.Expr:
    try:
        tree = sqlglot.parse_one(text, dialect=sqlglot_dialect(dialect))
    except (SqlglotError, RecursionError) as exc:
        raise StatementParseError(type(exc).__name__) from None
    if tree is None or isinstance(tree, exp.Command):
        raise StatementParseError("unsupported statement shape")
    return tree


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


def dot_parts(node: exp.Expr) -> Parts | None:
    """Flatten ``a.b.c`` Dot chains of identifiers; None if anything else is inside."""
    out: list[str] = []
    stack: list[exp.Expr] = [node]
    while stack:
        cur = stack.pop()
        if isinstance(cur, exp.Dot):
            stack.append(cur.expression)
            stack.append(cur.this)
        else:
            name = _ident(cur)
            if name is None:
                return None
            out.append(name)
    # stack pops this before expression, so ``out`` is already left to right
    return tuple(out)


def table_parts(tbl: exp.Table) -> Parts | None:
    """Name parts of a Table node, or None for function-like sources."""
    this = tbl.this
    if isinstance(this, exp.Parameter):
        inner = this.this
        name = inner.name if isinstance(inner, exp.Expr) else str(inner)
        return ("@" + name,)
    prefix: list[str] = []
    for key in ("catalog", "db"):
        value = tbl.args.get(key)
        if value is not None:
            ident = _ident(value)
            if ident is not None:
                prefix.append(ident)
    if isinstance(this, exp.Dot):
        flat = dot_parts(this)
        return None if flat is None else (*prefix, *flat)
    base = _ident(this)
    if base is None:
        return None
    return (*prefix, base)


def _function_parts(tbl: exp.Table) -> Parts | None:
    """``schema.fn(args)`` used as a table source (Table(this=Anonymous))."""
    this = tbl.this
    if not isinstance(this, exp.Anonymous):
        return None
    parts: list[str] = []
    for key in ("catalog", "db"):
        ident = _ident(tbl.args.get(key))
        if ident is not None:
            parts.append(ident)
    parts.append(str(this.this))
    return tuple(parts) if len(parts) >= 2 else None


def _alias_of(tbl: exp.Table) -> str | None:
    alias = tbl.args.get("alias")
    if isinstance(alias, exp.TableAlias):
        return _ident(alias.this)
    return None


def _norm(name: str) -> str:
    return name.lower()


def _columns_of(node: exp.Expr | None) -> list[exp.Column]:
    return list(node.find_all(exp.Column)) if node is not None else []


def _clip(sql: str) -> str:
    return sql if len(sql) <= RULE_SQL_LIMIT else sql[: RULE_SQL_LIMIT - 3] + "..."


class _Extractor:
    def __init__(self, root: exp.Expr, *, dialect: str = "tsql") -> None:
        self.root = root
        self.dialect = dialect
        self.info = StatementInfo()
        self.cte_names = {_norm(c.alias) for c in root.find_all(exp.CTE) if c.alias}
        # alias (or bare name) -> parts, for every real table source in the statement
        self.aliases: dict[str, Parts] = {}
        self.target_nodes: set[int] = set()  # id() of Table nodes that are write-only targets
        self.skip_nodes: set[int] = set()  # alias-only Table nodes (UPDATE s / DELETE s)
        self.target_parts: Parts | None = None

    # -- discovery ----------------------------------------------------------------------
    def run(self) -> StatementInfo:
        tables = list(self.root.find_all(exp.Table))
        for tbl in tables:
            parts = table_parts(tbl)
            if parts is None or self._is_cte(parts):
                continue
            self.aliases[_norm(_alias_of(tbl) or parts[-1])] = parts
        self._find_target()
        self._collect_tables(tables)
        self._collect_calls()
        self._collect_columns()
        self._collect_rules()
        return self.info

    def _is_cte(self, parts: Parts) -> bool:
        return len(parts) == 1 and _norm(parts[0]) in self.cte_names

    def _find_target(self) -> None:
        root = self.root
        if isinstance(root, exp.Insert):
            this = root.this
            tbl = this.this if isinstance(this, exp.Schema) else this
            if isinstance(tbl, exp.Table):
                self.target_nodes.add(id(tbl))
                self._set_target(tbl)
                if isinstance(this, exp.Schema):
                    cols = {n for e in this.expressions if (n := _ident(e)) is not None}
                    self._write_cols(tbl, cols)
        elif isinstance(root, exp.Merge):
            if isinstance(root.this, exp.Table):
                self.target_nodes.add(id(root.this))
                self._set_target(root.this)
        elif isinstance(root, exp.Update):
            self._update_target(root)
        elif isinstance(root, exp.Delete):
            self._delete_target(root)
        elif isinstance(root, exp.TruncateTable):
            for t in root.find_all(exp.Table):
                self.target_nodes.add(id(t))
                self._set_target(t)
        elif isinstance(root, exp.Create):
            this = root.this
            tbl = this.this if isinstance(this, exp.Schema) else this
            if isinstance(tbl, exp.Table):
                self.target_nodes.add(id(tbl))
                self._set_target(tbl)
                if root.args.get("kind") and str(root.args.get("kind")).upper().startswith("TEMP"):
                    parts = table_parts(tbl)
                    if parts is not None and len(parts) == 1:
                        self.info.into_targets.add(parts)
        into = self.root.args.get("into")
        if isinstance(into, exp.Into) and isinstance(into.this, exp.Table):
            self.target_nodes.add(id(into.this))
            parts = table_parts(into.this)
            if parts is not None:
                self.info.into_targets.add(parts)
            self._set_target(into.this)

    def _set_target(self, tbl: exp.Table) -> None:
        parts = table_parts(tbl)
        if parts is not None:
            self.target_parts = parts
            self.info.writes.setdefault(parts, set())

    def _write_cols(self, tbl: exp.Table, cols: set[str]) -> None:
        parts = table_parts(tbl)
        if parts is not None:
            self.info.writes.setdefault(parts, set()).update(cols)

    def _update_target(self, root: exp.Update) -> None:
        this = root.this
        if not isinstance(this, exp.Table):
            return
        parts = table_parts(this)
        if parts is None:
            return
        self.target_nodes.add(id(this))
        alias_hit = self.aliases.get(_norm(parts[-1])) if len(parts) == 1 else None
        # ``UPDATE s SET .. FROM real AS s``: the alias node is not a table read or write itself
        sources = [t for t in root.find_all(exp.Table) if t is not this]
        matched = None
        for t in sources:
            tp = table_parts(t)
            if tp is None:
                continue
            if len(parts) == 1 and _norm(_alias_of(t) or tp[-1]) == _norm(parts[0]):
                matched = t
                break
        if matched is not None:
            self.target_nodes.add(id(matched))
            real = table_parts(matched)
            if real is not None:
                self.target_parts = real
                self.info.writes.setdefault(real, set())
        elif alias_hit is None or alias_hit == parts:
            self.target_parts = parts
            self.info.writes.setdefault(parts, set())
        else:
            self.target_parts = alias_hit
            self.info.writes.setdefault(alias_hit, set())
        cols = {
            n
            for e in root.expressions
            if isinstance(e, exp.EQ) and isinstance(e.this, exp.Column) and (n := e.this.name)
        }
        if self.target_parts is not None:
            self.info.writes[self.target_parts].update(cols)

    def _delete_target(self, root: exp.Delete) -> None:
        aliases = [
            t
            for t in (root.args.get("tables") or [])
            if isinstance(t, exp.Table)
            and (_ident(t.this) or "").upper() != "TOP"  # DELETE TOP (n) FROM x
        ]
        for t in root.args.get("tables") or []:
            if isinstance(t, exp.Table) and (_ident(t.this) or "").upper() == "TOP":
                self.skip_nodes.add(id(t))
        this = root.this
        if aliases and isinstance(this, exp.Table):
            for a in aliases:
                self.skip_nodes.add(id(a))
                name = table_parts(a)
                if name is None:
                    continue
                hit = None
                for t in root.find_all(exp.Table):
                    tp = table_parts(t)
                    if tp is None or t is a:
                        continue
                    if _norm(_alias_of(t) or tp[-1]) == _norm(name[-1]) and len(name) == 1:
                        hit = t
                        break
                tgt = hit if hit is not None else None
                if tgt is not None:
                    self.target_nodes.add(id(tgt))
                    self._set_target(tgt)
                else:
                    self.target_nodes.add(id(a))
                    self._set_target(a)
        elif isinstance(this, exp.Table):
            self.target_nodes.add(id(this))
            self._set_target(this)

    # -- reads, calls -------------------------------------------------------------------
    def _collect_tables(self, tables: list[exp.Table]) -> None:
        for tbl in tables:
            if id(tbl) in self.target_nodes or id(tbl) in self.skip_nodes:
                continue
            fn = _function_parts(tbl)
            if fn is not None:
                if fn[-1].lower() not in XML_METHODS:
                    self.info.calls.add(fn)
                continue
            if isinstance(tbl.this, exp.Anonymous):
                continue  # xml methods and other function-like sources without a schema
            parts = table_parts(tbl)
            if parts is None or self._is_cte(parts):
                continue
            self.info.reads.setdefault(parts, set())

    def _collect_calls(self) -> None:
        for dot in self.root.find_all(exp.Dot):
            if isinstance(dot.expression, exp.Anonymous):
                if str(dot.expression.this).lower() in XML_METHODS:
                    continue  # xml column methods, not function calls
                left = dot_parts(dot.this)
                if left is not None:
                    self.info.calls.add((*left, str(dot.expression.this)))
        for anon in self.root.find_all(exp.Anonymous):
            if isinstance(anon.parent, (exp.Dot, exp.Table)):
                continue
            name = str(anon.this)
            if name and name.lower() not in XML_METHODS:
                self.info.calls.add((name,))

    def _collect_columns(self) -> None:
        sources = [p for p in self.info.reads if not self._is_cte(p)]
        sole = sources[0] if len(sources) == 1 and not self.info.writes else None
        for col in self.root.find_all(exp.Column):
            name = col.name
            if not name:
                continue
            qualifier = _ident(col.args.get("table"))
            parts = self.aliases.get(_norm(qualifier)) if qualifier else sole
            if parts is not None and parts in self.info.reads:
                self.info.reads[parts].add(name)

    # -- rules --------------------------------------------------------------------------
    def _scope(self, node: exp.Expr) -> dict[str, Parts]:
        """Aliases visible at ``node``: its own sources plus those of enclosing selects."""
        chain: list[exp.Expr] = []
        cur: exp.Expr | None = node
        while cur is not None:
            if isinstance(cur, (exp.Select, exp.Update, exp.Delete, exp.Merge)):
                chain.append(cur)
            cur = cur.parent
        scope: dict[str, Parts] = {}
        for owner in reversed(chain):
            for tbl in self._direct_tables(owner):
                parts = table_parts(tbl)
                if parts is not None and not self._is_cte(parts):
                    scope[_norm(_alias_of(tbl) or parts[-1])] = parts
        return scope

    @staticmethod
    def _direct_tables(owner: exp.Expr) -> list[exp.Table]:
        found: list[exp.Table] = []
        roots: list[exp.Expr] = []
        for key in ("from_", "from", "using"):
            node = owner.args.get(key)
            if isinstance(node, exp.Expr):
                roots.append(node)
        for j in owner.args.get("joins") or []:
            roots.append(j)
        for key in ("this",):
            node = owner.args.get(key)
            if isinstance(node, exp.Table):
                found.append(node)
        for r in roots:
            if isinstance(r, exp.Table):
                found.append(r)
            for t in r.find_all(exp.Table):
                # stop at nested selects
                if t not in found and not any(
                    isinstance(a, exp.Select) and a is not owner for a in _ancestors_until(t, r)
                ):
                    found.append(t)
        return found

    def _tables_for(self, nodes: list[exp.Expr], scope: dict[str, Parts]) -> list[Parts]:
        out: list[Parts] = []
        for node in nodes:
            for col in _columns_of(node):
                q = _ident(col.args.get("table"))
                if q is None:
                    continue
                parts = scope.get(_norm(q))
                if parts is not None and parts not in out:
                    out.append(parts)
        if not out:
            for parts in scope.values():
                if parts not in out:
                    out.append(parts)
        return out

    def _add_rule(
        self, kind: str, nodes: list[exp.Expr], sql: str, scope: dict[str, Parts]
    ) -> None:
        cols = sorted({c.name for n in nodes for c in _columns_of(n) if c.name})
        self.info.rules.append(RuleDraft(kind, _clip(sql), self._tables_for(nodes, scope), cols))

    def _collect_rules(self) -> None:
        owners: list[exp.Expr] = list(
            self.root.find_all(exp.Select, exp.Update, exp.Delete, exp.Merge)
        )
        for owner in owners:
            scope = self._scope(owner)
            where = owner.args.get("where")
            if isinstance(where, exp.Where):
                self._add_rule("filter", [where.this], where.this.sql(dialect=self.dialect), scope)
            having = owner.args.get("having")
            if isinstance(having, exp.Having):
                self._add_rule(
                    "filter",
                    [having.this],
                    having.this.sql(dialect=self.dialect),
                    scope,
                )
            joins = list(owner.args.get("joins") or [])
            for tbl in self._direct_tables(owner):
                joins.extend(tbl.args.get("joins") or [])
            for join in joins:
                on = join.args.get("on")
                if isinstance(on, exp.Expr):
                    self._add_rule("join", [on], on.sql(dialect=self.dialect), scope)
            if isinstance(owner, exp.Merge):
                on = owner.args.get("on")
                if isinstance(on, exp.Expr):
                    self._add_rule("join", [on], on.sql(dialect=self.dialect), scope)
            group = owner.args.get("group")
            if isinstance(group, exp.Group) and isinstance(owner, exp.Select):
                aggs: list[exp.Expr] = [
                    a for e in owner.expressions for a in e.find_all(exp.AggFunc)
                ]
                self._add_rule(
                    "aggregation",
                    [group, *aggs],
                    group.sql(dialect=self.dialect),
                    scope,
                )


def _ancestors_until(node: exp.Expr, stop: exp.Expr) -> list[exp.Expr]:
    out: list[exp.Expr] = []
    cur = node.parent
    while cur is not None and cur is not stop:
        out.append(cur)
        cur = cur.parent
    return out


def extract(tree: exp.Expr, *, dialect: str = "tsql") -> StatementInfo:
    return _Extractor(tree, dialect=dialect).run()
