"""Analyse one module: statements -> reads/writes/calls/rules, temp-table folding, dynamic SQL."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field

from sqlglot.tokenizer_core import Token, TokenType

from noesis_lineage.catalog.source import ModuleRow
from noesis_lineage.parse.resolve import Resolver
from noesis_lineage.parse.splitter import (
    DML_KINDS,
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
        "CHECKPOINT", "SETUSER",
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


def _clip(text: str) -> str:
    return text if len(text) <= MESSAGE_LIMIT else text[: MESSAGE_LIMIT - 3] + "..."


def _is_temp(parts: Parts) -> bool:
    return len(parts) == 1 and parts[0][:1] in {"#", "@"}


def _temp_key(parts: Parts) -> str:
    return parts[0].lower()


class _Analyzer:
    def __init__(self, resolver: Resolver, module_id: str) -> None:
        self.resolver = resolver
        self.out = ModuleAnalysis(module_id)
        self.parsed = 0
        self.temp_sources: dict[str, set[str]] = {}
        self._issue_keys: set[tuple[str, str]] = set()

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
        elif kind == "UPDATE" and len(toks) > 1 and upper(toks[1]) == "STATISTICS":
            return
        elif kind in DML_KINDS:
            self._dml(stmt.text, line, idx, kind)
        elif kind == "EXEC":
            self._exec(toks, 1, source, idx, line, depth)
        elif kind == "DECLARE":
            self._declare(toks, source, idx, line)
        elif kind == "CREATE":
            self._create(toks, line)
        elif kind in _CONTROL_KINDS:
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
    def _dml(self, text: str, line: int, idx: int, kind: str) -> None:
        try:
            tree = parse_statement(text)
        except StatementParseError as exc:
            self.issue("parse_error", f"Could not parse {kind} statement ({exc})", line)
            return
        self._apply(extract(tree), line, idx)
        self.parsed += 1

    def _apply(self, info: StatementInfo, line: int, idx: int) -> None:
        stmt_reads: set[str] = set()
        for parts, cols in info.reads.items():
            self._read(parts, cols, line, stmt_reads)
        for parts in info.calls:
            node = self.resolver.resolve(parts)
            if node is not None and node.type in {"function", "procedure", "external"}:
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
            for src in sources:
                self.out.reads.setdefault(src, set())
                stmt_reads.add(src)
            return
        if self.resolver.is_system(parts):
            return
        node = self.resolver.resolve(parts)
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
        node = self.resolver.resolve(parts)
        if node is None and create:
            node = self.resolver.synthesize_table(parts)
        if node is None:
            self._unresolved(parts, line)
            return None
        return node.id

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
                ids = sorted(self.temp_sources.get(_temp_key(parts), set()))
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
        if parts:
            if _is_temp(parts):
                self.temp_sources.setdefault(_temp_key(parts), set())
            else:
                node_id = self._write_target(parts, line, create=False)
                if node_id is not None:
                    self.out.writes.setdefault(node_id, set())
        self._exec(toks, exec_at + 1, source, idx, line, depth)

    def _exec(
        self, toks: Sequence[Token], j: int, source: str, idx: int, line: int, depth: int
    ) -> None:
        n = len(toks)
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
        if parts[-1].lower() == "sp_executesql":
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
            return
        node = self.resolver.resolve(parts)
        if node is None:
            lowered = parts[-1].lower()
            if len(parts) == 1 and (lowered.startswith(("sp_", "xp_"))):
                return  # system procedure living in master
            self._unresolved(parts, line)
            return
        self.out.calls.add(node.id)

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


def analyze_module(row: ModuleRow, module_id: str, resolver: Resolver) -> ModuleAnalysis:
    run = _Analyzer(resolver, module_id)
    out = run.out
    if row.definition is None:
        run.issue(
            "encrypted",
            "Module is WITH ENCRYPTION; its definition is not readable, so nothing was parsed",
            None,
        )
        out.status = "failed"
        return out
    definition = row.definition
    if len(definition) > MAX_DEFINITION_CHARS:
        definition = definition[:MAX_DEFINITION_CHARS]
        run.issue(
            "truncated",
            f"Definition exceeds {MAX_DEFINITION_CHARS} characters; only the start was parsed",
            None,
        )
    try:
        tokens = tokenize(definition)
        header = parse_header(tokens)
    except SplitError as exc:
        run.issue("parse_error", f"Could not read the module header ({exc})", None)
        out.status = "failed"
        return out
    stmts = split_statements(tokens[header.body_start :], definition)
    for idx, stmt in enumerate(stmts):
        run.handle(stmt, definition, idx, None, 0)
    if out.issues:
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
