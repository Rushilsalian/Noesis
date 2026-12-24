"""Analyse one module: statements -> reads/writes/calls/rules, temp-table folding, dynamic SQL."""

from __future__ import annotations

import re
from collections.abc import Iterator, Mapping, Sequence
from dataclasses import dataclass, field, replace

from sqlglot import exp
from sqlglot.tokenizer_core import Token, TokenType

from noesis_lineage.catalog.source import ModuleRow, ScriptRow
from noesis_lineage.parse.columns import (
    CallArg,
    CallSite,
    ColumnEdgeOut,
    ColumnOrigin,
    ParamOut,
    PendingOut,
    Src,
    extract_column_edges,
    trace_assignments,
    trace_select,
)
from noesis_lineage.parse.flow import (
    FlowState,
    RawArg,
    bare_var_key,
    call_args,
    exec_args,
    list_parameters,
    parse_assign,
    parse_declare_tsql,
    parse_set,
    strip_into,
    tokenize_for,
    tsql_parameters,
)
from noesis_lineage.parse.known_columns import KnownColumns
from noesis_lineage.parse.pg_splitter import (
    parse_pg_module,
    split_pg_statements,
    unwrap_pg_segment,
)
from noesis_lineage.parse.proc_splitter import (
    PROC_DIALECTS,
    SQL_LANGUAGES,
    parse_proc_header,
    split_body,
)
from noesis_lineage.parse.resolve import NodeInfo, Resolver
from noesis_lineage.parse.splitter import (
    DML_KINDS,
    Header,
    SplitError,
    Stmt,
    is_keyword,
    is_string,
    parse_header,
    read_name,
    split_statements,
    tokenize,
    upper,
)
from noesis_lineage.parse.statements import (
    Parts,
    RuleDraft,
    StatementInfo,
    StatementParseError,
    extract,
    parse_statement,
    sqlglot_dialect,
    table_parts,
)

MAX_DEFINITION_CHARS = 1_000_000
MAX_DYNAMIC_DEPTH = 3
MESSAGE_LIMIT = 500

# Statements that need no lineage work (but may hold sub-selects in parentheses).
_CONTROL_KINDS = frozenset(
    {
        "BEGIN", "END", "IF", "ELSE", "WHILE", "RETURN", "SET", "PRINT", "RAISERROR", "THROW",
        "COMMIT", "ROLLBACK", "SAVE", "OPEN", "CLOSE", "DEALLOCATE", "FETCH", "DROP", "ALTER",
        "USE", "GOTO", "BREAK", "CONTINUE", "WAITFOR", "LABEL", "GRANT", "DENY", "REVOKE",
        "KILL", "DBCC", "BACKUP", "RESTORE", "BULK", "ENABLE", "DISABLE", "RECONFIGURE",
        "CHECKPOINT", "SETUSER", "UPDATE_STATISTICS",
    }
)  # fmt: skip


@dataclass(frozen=True, slots=True)
class Issue:
    code: str
    message: str
    line: int | None = None


@dataclass(frozen=True, slots=True)
class RuleOut:
    kind: str
    sql: str
    tables: list[str]
    columns: list[str]
    statement_index: int


@dataclass(slots=True)
class ModuleAnalysis:
    node_id: str
    status: str = "ok"
    issues: list[Issue] = field(default_factory=list)
    reads: dict[str, set[str]] = field(default_factory=dict)
    writes: dict[str, set[str]] = field(default_factory=dict)
    calls: set[str] = field(default_factory=set)
    references: set[str] = field(default_factory=set)
    rules: list[RuleOut] = field(default_factory=list)
    column_edges: list[ColumnEdgeOut] = field(default_factory=list)
    parameters: list[ParamOut] = field(default_factory=list)
    call_sites: list[CallSite] = field(default_factory=list)


def blocking_issues(analysis: ModuleAnalysis) -> bool:
    """True when an issue means the module was only partly read (variable_unresolved is a note)."""
    return any(i.code != "variable_unresolved" for i in analysis.issues)


_PSEUDO_KINDS = frozenset({"ASSIGN", "PERFORM"})


def _indexed(stmts: Sequence[Stmt]) -> Iterator[tuple[int, Stmt]]:
    """``(statement index, stmt)``; flow-only pseudo statements do not advance the index."""
    idx = 0
    for stmt in stmts:
        yield idx, stmt
        if stmt.kind not in _PSEUDO_KINDS:
            idx += 1


def _clip(text: str) -> str:
    return text if len(text) <= MESSAGE_LIMIT else text[: MESSAGE_LIMIT - 3] + "..."


def _is_temp(parts: Parts) -> bool:
    return len(parts) == 1 and parts[0][:1] in {"#", "@"}


def _temp_key(parts: Parts) -> str:
    return parts[0].lower()


@dataclass(frozen=True, slots=True)
class RowSource:
    """What the row pseudo-tables of a trigger body or trigger function stand for."""

    records: tuple[tuple[str, str], ...] = ()  # tables behind NEW / OLD
    transition: Mapping[str, tuple[str, str]] = field(default_factory=dict)  # inserted -> table
    too_many: int = 0  # bound to this many tables, so rows are not traced


_OUTPUT_QUALIFIER = "__output"


def substitute_row_tables(tree: exp.Expr, transition: Mapping[str, tuple[str, str]]) -> None:
    """Read ``FROM inserted i`` as ``FROM <parent table> AS i``.

    ``OUTPUT inserted.x`` names the row of its own statement, not of the trigger, so those
    qualifiers are renamed to something no source answers to."""
    ctes = {c.alias.lower() for c in tree.find_all(exp.CTE) if c.alias}
    for output in tree.find_all(exp.Returning):
        for col in output.find_all(exp.Column):
            if col.table.lower() in transition:
                col.set("table", exp.to_identifier(_OUTPUT_QUALIFIER))
    for tbl in list(tree.find_all(exp.Table)):
        parts = table_parts(tbl)
        if parts is None or len(parts) != 1:
            continue
        name = parts[0].lower()
        parent = transition.get(name)
        if parent is None or name in ctes:
            continue
        if not tbl.args.get("alias"):
            tbl.set("alias", exp.TableAlias(this=exp.to_identifier(parts[0])))
        tbl.set("db", exp.to_identifier(parent[0], quoted=True))
        tbl.set("this", exp.to_identifier(parent[1], quoted=True))


class _Analyzer:
    def __init__(
        self,
        resolver: Resolver,
        module_id: str,
        *,
        target_self: bool = False,
        target_columns: Sequence[str] | None = None,
        known_columns: Mapping[tuple[str, str], Sequence[str]] | None = None,
        dialect: str = "tsql",
    ) -> None:
        self.resolver = resolver
        self.out = ModuleAnalysis(module_id)
        self.parsed = 0
        self.temp_sources: dict[str, set[str]] = {}
        self.temp_col_scopes: dict[str, dict[str, list[ColumnOrigin]]] = {}
        self.proc_sources: set[str] = set()  # procedures that fill temp tables (INSERT ... EXEC)
        self._exec_target: str | None = None
        self._issue_keys: set[tuple[str, str]] = set()
        self.target_self = target_self
        self.target_columns = target_columns
        self.known_columns = KnownColumns.of(known_columns)
        self.flavour = dialect  # our name (ansi, mysql, ...); `dialect` is sqlglot's
        self.dialect = sqlglot_dialect(dialect)
        self.package: tuple[str, str] | None = None  # (schema, package) of an Oracle subprogram
        self.local_routines: set[str] = set()  # PL/SQL subprograms declared inside the module
        self.flow = FlowState(module_id)
        self.transition: Mapping[str, tuple[str, str]] = {}

    def set_rows(self, rows: RowSource) -> None:
        self.transition = rows.transition
        if rows.records:
            tables: list[tuple[Parts, dict[str, str]]] = [
                (t, {c.lower(): c for c in self.known_columns.names(t)}) for t in rows.records
            ]
            self.flow.records = {"new": tables, "old": tables}
        if rows.too_many:
            self.issue(
                "truncated",
                f"Trigger function of {rows.too_many} tables; its columns are not traced per table",
                None,
            )

    def _parse(self, text: str) -> exp.Expr:
        tree = parse_statement(text, dialect=self.dialect)
        if self.transition:
            substitute_row_tables(tree, self.transition)
        return tree

    # -- issues -------------------------------------------------------------------------
    def issue(self, code: str, message: str, line: int | None, *, once: str | None = None) -> None:
        key = (code, once if once is not None else f"{message}@{line}")
        if key in self._issue_keys:
            return
        self._issue_keys.add(key)
        self.out.issues.append(Issue(code, _clip(message), line))

    # -- statement dispatch ---------------------------------------------------------------
    def handle(self, stmt: Stmt, source: str, idx: int, line: int | None, depth: int) -> None:
        line = line if line is not None else stmt.line
        kind = stmt.kind
        toks = stmt.tokens
        if kind == "INSERT" and self._exec_index(toks) is not None:
            self._insert_exec(toks, source, idx, line, depth)
        elif kind in DML_KINDS or kind == "CREATE_TABLE_AS":
            self._dml(stmt.text, line, idx, kind, toks)
        elif kind == "EXEC":
            self._exec(toks, 1, source, idx, line, depth)
        elif kind == "CALL":
            self._call(toks, line, stmt.text)
        elif kind == "PERFORM":
            self._perform(stmt.text, line)
        elif kind == "ASSIGN":
            self._flow_assign(stmt.text)
        elif kind == "DYNAMIC":
            self.parsed += 1
            self.issue("dynamic_sql", stmt.text, line)
        elif kind == "DECLARE":
            self._flow_declare(toks, source)
            self._declare(toks, source, idx, line)
        elif kind == "CREATE":
            self._create(toks, line)
        elif kind in _CONTROL_KINDS:
            if kind == "SET" and self.flavour == "tsql":
                for a in parse_set(stmt.text, "tsql"):
                    self._bind(a.name, a.rhs, line)
            self._subqueries(toks, source, idx, line)
        else:
            self.issue(
                "unsupported_statement",
                f"Statement starting with '{kind[:30]}' is not understood",
                line,
            )

    @staticmethod
    def _exec_index(toks: Sequence[Token]) -> int | None:
        depth = 0
        for i, t in enumerate(toks):
            if t.token_type is TokenType.L_PAREN:
                depth += 1
            elif t.token_type is TokenType.R_PAREN:
                depth -= 1
            elif (
                depth == 0 and i > 0 and upper(t) in {"EXEC", "EXECUTE"} and is_keyword(t, upper(t))
            ):
                return i
        return None

    # -- DML ----------------------------------------------------------------------------
    def _dml(self, text: str, line: int, idx: int, kind: str, toks: Sequence[Token] = ()) -> None:
        into_vars: list[str] | None = None
        if self.flavour != "tsql" and kind in {"SELECT", "WITH"}:
            stripped = strip_into(text, self.flavour)
            if stripped is not None:
                text, into_vars = stripped
        try:
            tree = self._parse(text)
        except StatementParseError as exc:
            self.issue("parse_error", f"Could not parse {kind} statement ({exc})", line)
            self._write_fallback(kind, toks, line)
            for name in into_vars or []:
                self.flow.mark_opaque(name)
            if self.flavour == "tsql" and kind == "SELECT":
                head = re.split(r"\bFROM\b", text, maxsplit=1, flags=re.I)[0]
                for name in re.findall(r"(@\w+)\s*=", head):
                    self.flow.mark_opaque(name)
            return
        info = extract(tree, dialect=self.dialect)
        if self.dialect == "postgres" or self.flavour in PROC_DIALECTS:
            # In PL/pgSQL, `SELECT col INTO local_var FROM tbl` writes to a variable, not a table.
            info.into_targets = {p for p in info.into_targets if len(p) > 1}
            info.writes = {
                p: cols
                for p, cols in info.writes.items()
                if not (p not in info.into_targets and len(p) == 1 and "SELECT" in kind)
            }
        self._apply(info, line, idx)
        self._collect_column_edges(tree, line)
        self._flow_select(tree, into_vars, line)
        self.parsed += 1

    def _call(self, toks: Sequence[Token], line: int, text: str = "") -> None:
        """``CALL name(...)`` and bare PL/SQL calls: a ``calls`` edge, or unresolved."""
        parts, _ = read_name(toks, 0)
        if not parts:
            self.issue("unsupported_statement", "CALL target is not understood", line)
            return
        self.parsed += 1
        node = None
        if self.package is not None and len(parts) == 1:
            node = self.resolver.lookup(self.package[0], f"{self.package[1]}.{parts[0]}")
        if node is None:
            node = self.resolver.resolve(parts)
        if node is not None:
            self.out.calls.add(node.id)
            self._record_text_call(node, text, line)
            return
        first = parts[0].lower()
        if len(parts) == 1 and first in self.local_routines:
            return
        if first.startswith(("dbms_", "utl_", "apex_", "system$", "sys")) or parts[-1].lower() in {
            "raise_application_error"
        }:
            return  # built-in package or system procedure
        self._unresolved(parts, line)

    # -- variables, parameters and calls (parse/flow.py) --------------------------------------
    def _expr_origins(self, text: str) -> list[ColumnOrigin] | None:
        """Origins of a scalar expression; None when it cannot be parsed."""
        try:
            tree = self._parse("SELECT " + text)
            items = trace_select(
                tree,
                dialect=self.dialect,
                known_columns=self.known_columns,
                temp_scopes=self.temp_col_scopes,
                scope=self.flow,
            )
        except StatementParseError:
            return None
        return [o for _, origs in items for o in origs]

    def _bind(self, name: str, rhs: str | None, line: int | None) -> None:
        if rhs is None:
            self.flow.declare(name)
            return
        mark = len(self.flow.unknown_hits)
        origins = self._expr_origins(rhs)
        hits = len(self.flow.unknown_hits) > mark
        del self.flow.unknown_hits[mark:]
        if origins is None:
            self.flow.mark_opaque(name)
            return
        self.flow.assign(name, origins)
        if hits:
            self.flow.mark_opaque(name)

    def _flow_assign(self, text: str) -> None:
        try:
            if text.lstrip()[:3].upper() == "SET":
                for a in parse_set(text, self.flavour):
                    self._bind(a.name, a.rhs, None)
            else:
                one = parse_assign(text, self.flavour)
                if one is not None:
                    self._bind(one.name, one.rhs, None)
        except SplitError:
            return

    def _flow_declare(self, toks: Sequence[Token], source: str) -> None:
        if not toks or self.flavour != "tsql":
            return
        try:
            for a in parse_declare_tsql(source[toks[0].start : toks[-1].end + 1]):
                self._bind(a.name, a.rhs, None)
        except SplitError:
            return

    def _flow_select(self, tree: object, into_vars: list[str] | None, line: int) -> None:
        if not isinstance(tree, exp.Expr):
            return
        if into_vars:
            items = trace_select(
                tree,
                dialect=self.dialect,
                known_columns=self.known_columns,
                temp_scopes=self.temp_col_scopes,
                scope=self.flow,
            )
            for pos, name in enumerate(into_vars):
                if pos < len(items):
                    mark = len(self.flow.unknown_hits)
                    self.flow.assign(name, items[pos][1])
                    del self.flow.unknown_hits[mark:]
                else:
                    self.flow.mark_opaque(name)
        elif self.flavour == "tsql" and isinstance(tree, exp.Select):
            for key, origins in trace_assignments(
                tree,
                dialect=self.dialect,
                known_columns=self.known_columns,
                temp_scopes=self.temp_col_scopes,
                scope=self.flow,
            ):
                self.flow.assign(self.flow.names.get(key, key), origins)
        self._drain_unknown(line)

    def _drain_unknown(self, line: int | None) -> None:
        for key in dict.fromkeys(self.flow.unknown_hits):
            name = self.flow.names.get(key, key)
            self.issue(
                "variable_unresolved",
                f"Variable {name} is set by dynamic or unparseable SQL; its column origins "
                "are unknown",
                line,
                once=key,
            )
        self.flow.unknown_hits.clear()

    def _origin_src(self, o: ColumnOrigin) -> Src | None:
        if o.pending is not None:
            return Src("", "", "column", o.kind, o.via, o.expression, o.pending)
        if o.param:
            return Src(self.out.node_id, o.column, "parameter", o.kind, o.via, o.expression)
        node = self._resolve_col_node(o.parts)
        if node is None:
            return None
        return Src(node, o.column, "column", o.kind, o.via, o.expression)

    def _record_call(self, node: NodeInfo, raw: Sequence[RawArg], line: int | None) -> None:
        if node.type not in {"function", "procedure"}:
            return
        args: list[CallArg] = []
        outs: list[tuple[int, str]] = []
        for pos, ra in enumerate(raw):
            origins = self._expr_origins(ra.text) if ra.text else []
            srcs = tuple(s for o in origins or [] if (s := self._origin_src(o)) is not None)
            key = bare_var_key(ra.text, self.flow) if ra.text else None
            out_key = key if key is not None and (ra.output or self.flavour != "tsql") else None
            if out_key is not None:
                outs.append((pos, out_key))
            args.append(CallArg(ra.name, pos, srcs, out_key))
        site = CallSite(node.id, tuple(args), line)
        self.out.call_sites.append(site)
        for pos, key in outs:
            self.flow.assign(
                self.flow.names.get(key, key),
                [ColumnOrigin((), key, "direct", pending=PendingOut(site, pos))],
            )
        self._drain_unknown(line)

    def _record_text_call(self, node: NodeInfo, text: str, line: int | None) -> None:
        if not text:
            return
        try:
            toks = tokenize_for(self.flavour, text)
            _, i = read_name(toks, 0)
            raw = call_args(text, toks, i)
        except SplitError:
            return
        self._record_call(node, raw, line)

    def _perform(self, text: str, line: int) -> None:
        try:
            toks = tokenize_for(self.flavour, text)
            parts, i = read_name(toks, 0)
            raw = call_args(text, toks, i)
        except SplitError:
            return
        node = self.resolver.resolve(parts) if parts else None
        if node is not None:
            self._record_call(node, raw, line)

    def set_params(self, params: Sequence[ParamOut]) -> None:
        self.out.parameters = list(params)
        self.flow.set_params(params)

    def finish(self) -> None:
        """Edges that carry values into OUT / INOUT parameters."""
        for p, o in self.flow.out_param_sources():
            src = self._origin_src(o)
            if src is None:
                continue
            self.out.column_edges.append(
                ColumnEdgeOut(
                    src.node, src.column, self.out.node_id, p.name, src.kind, src.expression,
                    src.role, "parameter", src.via, src.pending,
                )
            )  # fmt: skip

    def _resolve_col_node(self, parts: Parts | None) -> str | None:
        if parts is None:
            return self.out.node_id
        if _is_temp(parts) or self.resolver.is_system(parts):
            return None
        node = self.resolver.resolve(parts)
        return node.id if node is not None else None

    def _collect_column_edges(self, tree: object, line: int | None = None) -> None:
        if not isinstance(tree, exp.Expr):
            return
        drafts = extract_column_edges(
            tree,
            dialect=self.dialect,
            target_self=self.target_self,
            target_columns=self.target_columns,
            known_columns=self.known_columns,
            temp_scopes=self.temp_col_scopes,
            scope=self.flow,
        )
        for d in drafts:
            from_role = "column"
            if d.pending is not None:
                from_id: str | None = ""
            elif d.from_param:
                from_id = self.out.node_id
                from_role = "parameter"
            else:
                from_id = self._resolve_col_node(d.from_parts)
            to_id = self._resolve_col_node(d.to_parts)
            if from_id is None or to_id is None:
                continue
            if from_id == to_id and from_role == "column":
                continue
            self.out.column_edges.append(
                ColumnEdgeOut(
                    from_node=from_id,
                    from_col=d.from_col,
                    to_node=to_id,
                    to_col=d.to_col,
                    kind=d.kind,
                    expression=d.expression,
                    from_role=from_role,
                    via=d.via,
                    pending=d.pending,
                )
            )
        self._drain_unknown(line)

    def _write_fallback(self, kind: str, toks: Sequence[Token], line: int) -> None:
        """Keep the write edge of an unparseable INSERT/UPDATE/DELETE from its leading tokens."""
        parts = fallback_write_target(kind, toks)
        if parts is None:
            return
        if _is_temp(parts):
            self.temp_sources.setdefault(_temp_key(parts), set())
        else:
            node_id = self._write_target(parts, line, create=False)
            if node_id is not None:
                self.out.writes.setdefault(node_id, set())
        self.parsed += 1

    def _apply(self, info: StatementInfo, line: int, idx: int) -> None:
        stmt_reads: set[str] = set()
        for parts, cols in info.reads.items():
            self._read(parts, cols, line, stmt_reads)
        for parts in info.calls:
            node = self.resolver.resolve(parts)
            if node is not None and node.type in {"function", "procedure"}:
                self.out.calls.add(node.id)
        for parts, cols in info.writes.items():
            if _is_temp(parts):
                self.temp_sources.setdefault(_temp_key(parts), set()).update(stmt_reads)
                continue
            create = parts in info.into_targets
            node_id = self._write_target(parts, line, create=create)
            if node_id is not None:
                self.out.writes.setdefault(node_id, set()).update(cols)
        for draft in info.rules:
            self._rule(draft, idx)

    def _read(self, parts: Parts, cols: set[str], line: int, stmt_reads: set[str]) -> None:
        if _is_temp(parts):
            sources = self.temp_sources.get(_temp_key(parts))
            if sources is None:
                self.issue(
                    "temp_table_unresolved",
                    f"Temp table or table variable '{parts[0]}' is read before anything is "
                    "written to it in this module",
                    line,
                    once=parts[0].lower(),
                )
                return
            for src in sources - self.proc_sources:
                self.out.reads.setdefault(src, set())
                stmt_reads.add(src)
            return
        if self.resolver.is_system(parts):
            return
        node = self._resolve(parts, line)
        if node is None:
            self._unresolved(parts, line)
            return
        if node.type in {"function", "procedure"}:
            self.out.calls.add(node.id)
            return
        self.out.reads.setdefault(node.id, set()).update(cols)
        stmt_reads.add(node.id)

    def _write_target(self, parts: Parts, line: int, *, create: bool) -> str | None:
        if self.resolver.is_system(parts):
            return None
        node = self._resolve(parts, line)
        if node is None and create:
            node = self.resolver.synthesize_table(parts)
        if node is None:
            self._unresolved(parts, line)
            return None
        return node.id

    def _resolve(self, parts: Parts, line: int) -> NodeInfo | None:
        """Resolve a table name; file and dbt scans infer an undefined table."""
        node = self.resolver.resolve(parts, infer=True)
        if node is not None and self.resolver.inferred.get(node.id, 0) is None:
            self.resolver.inferred[node.id] = line
        return node

    def _unresolved(self, parts: Parts, line: int) -> None:
        name = ".".join(p for p in parts)
        self.issue(
            "unresolved_reference",
            f"Object '{name}' was not found in the catalog",
            line,
            once=name.lower(),
        )

    def _rule(self, draft: RuleDraft, idx: int) -> None:
        tables: list[str] = []
        for parts in draft.tables:
            if _is_temp(parts):
                known = self.temp_sources.get(_temp_key(parts), set())
                ids = sorted(known - self.proc_sources)
            else:
                node = None if self.resolver.is_system(parts) else self.resolver.resolve(parts)
                ids = [node.id] if node is not None and node.type != "procedure" else []
            for i in ids:
                if i not in tables:
                    tables.append(i)
        self.out.rules.append(RuleOut(draft.kind, draft.sql, tables, draft.columns, idx))

    # -- other statement kinds ------------------------------------------------------------
    def _subqueries(self, toks: Sequence[Token], source: str, idx: int, line: int) -> None:
        """Parse ``( SELECT ... )`` groups inside control statements (``IF EXISTS (...)``)."""
        i = 0
        n = len(toks)
        while i < n:
            if (
                toks[i].token_type is TokenType.L_PAREN
                and i + 1 < n
                and upper(toks[i + 1]) in {"SELECT", "WITH"}
            ):
                depth = 0
                j = i
                while j < n:
                    if toks[j].token_type is TokenType.L_PAREN:
                        depth += 1
                    elif toks[j].token_type is TokenType.R_PAREN:
                        depth -= 1
                        if depth == 0:
                            break
                    j += 1
                inner = toks[i + 1 : j]
                if inner:
                    text = source[inner[0].start : inner[-1].end + 1]
                    self._dml(text, inner[0].line, idx, "SELECT")
                i = j + 1
            else:
                i += 1

    def _declare(self, toks: Sequence[Token], source: str, idx: int, line: int) -> None:
        depth = 0
        cursor_at: int | None = None
        for i, t in enumerate(toks):
            if t.token_type is TokenType.L_PAREN:
                depth += 1
            elif t.token_type is TokenType.R_PAREN:
                depth -= 1
            elif depth == 0 and cursor_at is None and upper(t) == "CURSOR":
                cursor_at = i
            elif cursor_at is not None and depth == 0 and upper(t) == "FOR":
                body = toks[i + 1 :]
                if body:
                    text = source[body[0].start : body[-1].end + 1]
                    self._dml(text, body[0].line, idx, "SELECT")
                return
        if cursor_at is not None:
            self.issue("parse_error", "Cursor declaration without FOR <select>", line)
            return
        self._subqueries(toks, source, idx, line)

    def _create(self, toks: Sequence[Token], line: int) -> None:
        if len(toks) > 2 and upper(toks[1]) == "TABLE":
            parts, _ = read_name(toks, 2)
            if parts and not _is_temp(parts) and self.resolver.resolve(parts) is None:
                self.resolver.synthesize_table(parts)

    # -- EXEC / dynamic SQL ---------------------------------------------------------------
    def _insert_exec(
        self, toks: Sequence[Token], source: str, idx: int, line: int, depth: int
    ) -> None:
        exec_at = self._exec_index(toks)
        assert exec_at is not None
        j = 1
        if j < len(toks) and upper(toks[j]) == "INTO":
            j += 1
        parts, _ = read_name(toks, j)
        self._exec(toks, exec_at + 1, source, idx, line, depth)
        proc = self._exec_target
        if not parts:
            return
        if _is_temp(parts):
            sources = self.temp_sources.setdefault(_temp_key(parts), set())
            if proc is not None:
                sources.add(proc)
                self.proc_sources.add(proc)
            else:
                self.issue(
                    "temp_table_unresolved",
                    f"Temp table or table variable '{parts[0]}' is filled by an EXEC whose "
                    "procedure is not known",
                    line,
                    once=parts[0].lower(),
                )
        else:
            node_id = self._write_target(parts, line, create=False)
            if node_id is not None:
                self.out.writes.setdefault(node_id, set())

    def _exec(
        self, toks: Sequence[Token], j: int, source: str, idx: int, line: int, depth: int
    ) -> None:
        n = len(toks)
        self._exec_target = None
        if (
            j + 2 < n
            and toks[j].token_type is TokenType.PARAMETER
            and toks[j + 2].token_type is TokenType.EQ
        ):
            j += 3  # EXEC @rc = proc
        if j >= n:
            return
        tok = toks[j]
        if tok.token_type is TokenType.L_PAREN:
            close = self._matching_paren(toks, j)
            text = self._literal(toks[j + 1 : close])
            self.parsed += 1
            if text is None:
                self.issue(
                    "dynamic_sql",
                    "EXEC(...) builds SQL at run time; the objects it touches are unknown",
                    line,
                )
            else:
                self._dynamic(text, idx, line, depth)
            return
        if tok.token_type is TokenType.PARAMETER and not (
            j + 1 < n and toks[j + 1].start == tok.end + 1 and upper(toks[j + 1]) == "AS"
        ):
            self.parsed += 1
            self.issue(
                "dynamic_sql", "EXEC @variable: the procedure name is only known at run time", line
            )
            return
        if is_keyword(tok, "AS"):
            return  # EXECUTE AS USER = ...
        parts, nxt = read_name(toks, j)
        if not parts:
            self.issue("unsupported_statement", "EXEC target is not understood", line)
            return
        self.parsed += 1
        raw_args = exec_args(source, toks, nxt)
        if parts[-1].lower() == "sp_executesql":
            for ra in raw_args:
                if ra.output and (key := bare_var_key(ra.text, self.flow)):
                    self.flow.mark_opaque(self.flow.names.get(key, key))
            k = nxt
            if (
                k + 2 < n
                and toks[k].token_type is TokenType.PARAMETER
                and toks[k + 2].token_type is TokenType.EQ
            ):
                k += 3  # @stmt = N'...'
            first_arg: list[Token] = []
            depth0 = 0
            while k < n:
                t = toks[k]
                if t.token_type is TokenType.L_PAREN:
                    depth0 += 1
                elif t.token_type is TokenType.R_PAREN:
                    depth0 -= 1
                elif t.token_type is TokenType.COMMA and depth0 == 0:
                    break
                first_arg.append(t)
                k += 1
            text = self._literal(first_arg)
            if text is None:
                self.issue(
                    "dynamic_sql",
                    "sp_executesql runs SQL built at run time; the objects it touches are unknown",
                    line,
                )
            else:
                self._dynamic(text, idx, line, depth)
            return
        if self.resolver.is_system(parts):
            self._opaque_outputs(raw_args)
            return
        node = self.resolver.resolve(parts)
        if node is None:
            self._opaque_outputs(raw_args)
            lowered = parts[-1].lower()
            if len(parts) == 1 and (lowered.startswith(("sp_", "xp_"))):
                return  # system procedure living in master
            self._unresolved(parts, line)
            return
        self.out.calls.add(node.id)
        self._exec_target = node.id
        self._record_call(node, raw_args, line)

    def _opaque_outputs(self, raw_args: Sequence[RawArg]) -> None:
        for ra in raw_args:
            if ra.output and (key := bare_var_key(ra.text, self.flow)):
                self.flow.mark_opaque(self.flow.names.get(key, key))

    @staticmethod
    def _matching_paren(toks: Sequence[Token], start: int) -> int:
        depth = 0
        for i in range(start, len(toks)):
            if toks[i].token_type is TokenType.L_PAREN:
                depth += 1
            elif toks[i].token_type is TokenType.R_PAREN:
                depth -= 1
                if depth == 0:
                    return i
        return len(toks)

    @staticmethod
    def _literal(toks: Sequence[Token]) -> str | None:
        """The text of 'a' [+ 'b' ...]; None when anything else (variables, calls) is involved."""
        if not toks:
            return None
        pieces: list[str] = []
        for i, t in enumerate(toks):
            if i % 2 == 0:
                if not is_string(t):
                    return None
                pieces.append(t.text)
            elif t.token_type is not TokenType.PLUS:
                return None
        if len(toks) % 2 == 0:
            return None
        return "".join(pieces)

    def _dynamic(self, text: str, idx: int, line: int, depth: int) -> None:
        if depth >= MAX_DYNAMIC_DEPTH:
            self.issue("dynamic_sql", "Dynamic SQL is nested too deeply to follow", line)
            return
        try:
            tokens = tokenize(text)
        except SplitError:
            self.issue("parse_error", "Could not tokenise literal dynamic SQL", line)
            return
        for stmt in split_statements(tokens, text):
            self.handle(stmt, text, idx, line, depth + 1)


def fallback_write_target(kind: str, toks: Sequence[Token]) -> Parts | None:
    """Write target of an INSERT/UPDATE/DELETE read from its first tokens.

    ``INSERT [INTO] name``, ``UPDATE [TOP (n)] name``, ``DELETE [TOP (n)] [FROM] name``.
    """
    n = len(toks)
    i = 1
    if kind != "INSERT" and i < n and upper(toks[i]) == "TOP":
        i += 1
        if i < n and toks[i].token_type is TokenType.L_PAREN:
            depth = 0
            while i < n:
                if toks[i].token_type is TokenType.L_PAREN:
                    depth += 1
                elif toks[i].token_type is TokenType.R_PAREN:
                    depth -= 1
                    if depth == 0:
                        i += 1
                        break
                i += 1
        elif i < n:
            i += 1  # TOP 5
        if i < n and upper(toks[i]) == "PERCENT":
            i += 1
    if kind == "INSERT" and i < n and upper(toks[i]) == "INTO":
        i += 1
    if kind == "DELETE" and i < n and upper(toks[i]) == "FROM":
        i += 1
    if kind not in {"INSERT", "UPDATE", "DELETE"}:
        return None
    parts, _ = read_name(toks, i)
    return parts or None


def _cut_definition(definition: str) -> tuple[str, list[Token], Header, bool]:
    """Tokenise, shortening an oversized definition at a line break until it tokenises."""
    if len(definition) <= MAX_DEFINITION_CHARS:
        tokens = tokenize(definition)
        return definition, tokens, parse_header(tokens), False
    limit = MAX_DEFINITION_CHARS
    last_error: SplitError | None = None
    for _ in range(8):
        cut = definition[:limit]
        newline = cut.rfind(chr(10))
        if newline > 0:
            cut = cut[:newline]
        try:
            tokens = tokenize(cut)
            return cut, tokens, parse_header(tokens), True
        except SplitError as exc:
            last_error = exc
            limit = int(limit * 0.8)
    raise last_error or SplitError("definition could not be tokenised")


def _analyze(
    row: ModuleRow,
    module_id: str,
    resolver: Resolver,
    known_columns: Mapping[tuple[str, str], Sequence[str]] | None = None,
    dialect: str = "tsql",
    rows: RowSource | None = None,
) -> ModuleAnalysis:
    run = _Analyzer(resolver, module_id, known_columns=known_columns, dialect=dialect)
    if rows is not None:
        run.set_rows(rows)
    out = run.out
    if row.definition is None:
        msg = (
            "Module definition is NULL/unreadable, so nothing was parsed"
            if dialect == "postgres"
            else "Module is WITH ENCRYPTION; its definition is not readable, so nothing was parsed"
        )
        if dialect in PROC_DIALECTS:
            msg = "Module definition is not available (NULL or no privilege); nothing was parsed"
        run.issue("definition_unavailable" if dialect in PROC_DIALECTS else "encrypted", msg, None)
        out.status = "failed"
        return out
    if dialect in PROC_DIALECTS:
        return _analyze_proc(run, row, known_columns, dialect)
    if dialect == "postgres":
        definition = row.definition
        truncated = len(definition) > MAX_DEFINITION_CHARS
        if truncated:
            definition = definition[:MAX_DEFINITION_CHARS]
            run.issue(
                "truncated",
                f"Definition exceeds {MAX_DEFINITION_CHARS} characters; only the start was parsed",
                None,
            )
        try:
            pg_body = parse_pg_module(definition, row.schema, row.name)
        except SplitError as exc:
            run.issue("parse_error", f"Could not read the postgres module header ({exc})", None)
            out.status = "failed"
            return out
        run.target_self = pg_body.header.object_kind == "VIEW" or pg_body.header.returns_table
        if pg_body.header.object_kind != "VIEW":
            run.set_params(list_parameters(definition, "postgres"))
        if known_columns is not None and run.target_self:
            mod_key = (row.schema.lower(), row.name.lower())
            if mod_key in known_columns:
                run.target_columns = known_columns[mod_key]
        if pg_body.language not in {"sql", "plpgsql"}:
            run.issue(
                "unsupported_statement",
                f"PostgreSQL procedural language '{pg_body.language}' is not SQL/PLpgSQL",
                None,
            )
            out.status = "failed"
            return out
        stmts, dyn_lines = split_pg_statements(pg_body)
        for dyn_line in dyn_lines:
            run.issue(
                "dynamic_sql",
                "Dynamic SQL via EXECUTE cannot be statically analysed",
                dyn_line,
            )
        for idx, stmt in _indexed(stmts):
            run.handle(stmt, pg_body.body_sql, idx, stmt.line, 0)
        run.finish()
        if blocking_issues(out):
            out.status = "partial" if run.parsed > 0 or truncated else "failed"
        return out
    try:
        definition, tokens, header, truncated = _cut_definition(row.definition)
    except SplitError as exc:
        run.issue("parse_error", f"Could not read the module header ({exc})", None)
        if len(row.definition) > MAX_DEFINITION_CHARS:
            run.issue("truncated", "Definition is too large and could not be cut cleanly", None)
        out.status = "failed"
        return out
    run.target_self = header.object_kind == "VIEW" or header.returns_table
    if known_columns is not None and run.target_self:
        mod_key = (row.schema.lower(), row.name.lower())
        if mod_key in known_columns:
            run.target_columns = known_columns[mod_key]
    if header.object_kind not in {"VIEW", "TRIGGER"}:
        run.set_params(tsql_parameters(definition))
    if truncated:
        run.issue(
            "truncated",
            f"Definition exceeds {MAX_DEFINITION_CHARS} characters; only the start was parsed",
            None,
        )
    stmts = split_statements(tokens[header.body_start :], definition)
    for idx, stmt in enumerate(stmts):
        run.handle(stmt, definition, idx, None, 0)
    run.finish()
    if blocking_issues(out):
        out.status = "partial" if run.parsed > 0 or truncated else "failed"
    return out


def _analyze_proc(
    run: _Analyzer,
    row: ModuleRow,
    known_columns: Mapping[tuple[str, str], Sequence[str]] | None,
    dialect: str,
) -> ModuleAnalysis:
    """MySQL, Oracle, Snowflake and ANSI modules: header, language check, unwrapped body."""
    out = run.out
    definition = row.definition or ""
    truncated = len(definition) > MAX_DEFINITION_CHARS
    if truncated:
        definition = definition[:MAX_DEFINITION_CHARS]
        run.issue(
            "truncated",
            f"Definition exceeds {MAX_DEFINITION_CHARS} characters; only the start was parsed",
            None,
        )
    try:
        header = parse_proc_header(definition, dialect)
    except SplitError as exc:
        run.issue("parse_error", f"Could not read the {dialect} module header ({exc})", None)
        out.status = "failed"
        return out
    run.target_self = header.kind == "VIEW" or header.returns_table
    if known_columns is not None and run.target_self:
        mod_key = (row.schema.lower(), row.name.lower())
        if mod_key in known_columns:
            run.target_columns = known_columns[mod_key]
    if header.kind != "VIEW":
        run.set_params(list_parameters(definition, dialect))
    if dialect == "oracle":
        if "." in row.name:
            run.package = (row.schema, row.name.split(".")[0])
        run.local_routines = {
            m.lower().strip('"')
            for m in re.findall(r"\b(?:PROCEDURE|FUNCTION)\s+(\"?\w+\"?)", header.body, re.I)
        }
    if header.language not in SQL_LANGUAGES:
        run.issue(
            "unsupported_language",
            f"Body language '{header.language}' is not SQL; the body was not parsed",
            None,
        )
        out.status = "failed"
        return out
    try:
        if header.kind == "VIEW":
            body = re.sub(
                r"\s+WITH\s+(?:READ\s+ONLY|CHECK\s+OPTION)(?:\s+CONSTRAINT\s+\S+)?\s*;?\s*\Z",
                "",
                header.body.strip().rstrip(";"),
                flags=re.IGNORECASE,
            )
            stmts = split_body("SELECT 1; " + body, dialect, line_base=header.line_base)[1:]
        else:
            body = header.body
            if dialect == "snowflake" and header.kind == "FUNCTION":
                lead = body.lstrip()[:12].upper()
                if not lead.startswith(("SELECT", "WITH", "BEGIN", "DECLARE", "(")):
                    body = "SELECT " + body
            stmts = split_body(
                body, dialect, line_base=header.line_base, decl_first=header.decl_first
            )
    except SplitError as exc:
        run.issue("parse_error", f"Could not split the {dialect} module body ({exc})", None)
        out.status = "failed"
        return out
    for idx, stmt in _indexed(stmts):
        run.handle(stmt, stmt.text, idx, stmt.line, 0)
    run.finish()
    if blocking_issues(out):
        out.status = "partial" if run.parsed > 0 or truncated else "failed"
    return out


def analyze_module(
    row: ModuleRow,
    module_id: str,
    resolver: Resolver,
    *,
    known_columns: Mapping[tuple[str, str], Sequence[str]] | None = None,
    dialect: str = "tsql",
    rows: RowSource | None = None,
) -> ModuleAnalysis:
    """Analyse one module; an unexpected error fails only this module, never the scan."""
    try:
        return _analyze(row, module_id, resolver, known_columns, dialect, rows)
    except Exception as exc:  # deliberately broad: one bad module must not abort a scan
        return ModuleAnalysis(
            module_id,
            status="failed",
            issues=[Issue("parse_error", f"Internal error while analysing ({type(exc).__name__})")],
        )


def merge_overloads(parts: Sequence[ModuleAnalysis]) -> ModuleAnalysis:
    """Routines that share one name share one node: the union of what each overload does."""
    out = parts[0]
    if len(parts) == 1:
        return out
    statements = max((r.statement_index + 1 for r in out.rules), default=0)
    for other in parts[1:]:
        for mine, theirs in ((out.reads, other.reads), (out.writes, other.writes)):
            for node, cols in theirs.items():
                mine.setdefault(node, set()).update(cols)
        out.calls |= other.calls
        out.references |= other.references
        out.rules += [
            replace(r, statement_index=r.statement_index + statements) for r in other.rules
        ]
        statements = max((r.statement_index + 1 for r in out.rules), default=statements)
        out.column_edges += other.column_edges
        out.call_sites += other.call_sites
        out.issues += other.issues
        names = {p.name.lower() for p in out.parameters}
        out.parameters += [p for p in other.parameters if p.name.lower() not in names]
    statuses = {p.status for p in parts}
    if len(statuses) > 1:
        out.status = "partial"
    out.issues.append(
        Issue(
            "unsupported_statement",
            f"{len(parts)} overloads share this name and are analysed together",
        )
    )
    return out


def analyze_script(
    row: ScriptRow,
    node_id: str,
    resolver: Resolver,
    *,
    known_columns: Mapping[tuple[str, str], Sequence[str]] | None = None,
    dialect: str = "tsql",
) -> ModuleAnalysis:
    """Analyse the statements of a ``.sql`` file that holds DML but no module definition.

    Statement lines are absolute file lines. A bad statement never aborts the file."""
    run = _Analyzer(resolver, node_id, known_columns=known_columns, dialect=dialect)
    out = run.out
    idx = 0
    for item in row.statements:
        try:
            if dialect == "postgres":
                stmts, dynamic = unwrap_pg_segment(item.text, item.line)
                if dynamic:
                    run.issue(
                        "dynamic_sql",
                        "EXECUTE builds SQL at run time; the objects it touches are unknown",
                        item.line,
                    )
                    run.parsed += 1
                for stmt in stmts:
                    run.handle(stmt, stmt.text, idx, stmt.line, 0)
                    idx += stmt.kind not in _PSEUDO_KINDS
            elif dialect in PROC_DIALECTS:
                for stmt in split_body(item.text, dialect, line_base=item.line - 1):
                    run.handle(stmt, stmt.text, idx, stmt.line, 0)
                    idx += stmt.kind not in _PSEUDO_KINDS
            else:
                for stmt in split_statements(tokenize(item.text), item.text):
                    run.handle(stmt, item.text, idx, item.line + stmt.line - 1, 0)
                    idx += stmt.kind not in _PSEUDO_KINDS
        except Exception as exc:  # one bad statement must not abort the file
            run.issue(
                "parse_error", f"Could not analyse a statement ({type(exc).__name__})", item.line
            )
    run.finish()
    if blocking_issues(out):
        out.status = "partial" if run.parsed > 0 else "failed"
    return out


def apply_dependency_fallback(analysis: ModuleAnalysis, dependency_ids: Sequence[str]) -> None:
    """For partial/failed modules, add dependency rows that parsing did not cover."""
    if analysis.status == "ok":
        return
    covered = set(analysis.reads) | set(analysis.writes) | analysis.calls
    added = 0
    for dep in sorted(set(dependency_ids)):
        if dep == analysis.node_id or dep in covered or dep in analysis.references:
            continue
        analysis.references.add(dep)
        added += 1
    if added:
        analysis.issues.append(
            Issue(
                "dependency_fallback",
                _clip(
                    f"{added} object(s) from sys.sql_expression_dependencies were added as "
                    "'references' edges because parsing did not cover them"
                ),
            )
        )
