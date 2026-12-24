"""Column flow through variables, parameters and EXEC/CALL (M6).

Per module a ``FlowState`` keeps a binding map ``variable -> origins``. Assignments
(``SET @v = ...``, ``SELECT @v = col FROM ...``, ``DECLARE @v = ...``, ``v := ...``,
``SELECT ... INTO v``, ``LET v := ...``) fill it; a read of a variable inside INSERT / UPDATE /
MERGE values or a select list resolves to the origins, and every local variable passed on adds
one ``<moduleNodeId>:<var>`` hop to ``via``. Control flow is not modelled: all assignments to a
variable are unioned, which can only add edges.

Edge shapes written to ``columnEdges``:

* ``param -> column``: ``fromRole: parameter``, ``fromNode`` = the module, ``fromColumn`` = the
  parameter name as declared (``@id`` in T-SQL), ``via`` = local variables in between.
* ``column -> out param``: ``toRole: parameter``, ``toNode`` = the module, when the module
  assigns an OUT / INOUT parameter.
* call ``EXEC B @p = <src>`` / ``CALL b(<src>)`` / ``PERFORM b(<src>)``, per source of an argument:
  ``src -> B.@p`` with ``toRole: parameter`` (``via`` = the caller's variables), and for each
  column ``B.@p`` reaches, ``src -> column`` with ``via`` = caller variables, ``B:@p``, then the
  variables inside ``B`` (and any deeper callee hops).
* an OUT / INOUT argument that is a bare variable receives the callee's sources of that
  parameter, ``via`` = callee hops, ``B:@out``, then caller variables.

Callee summaries are memoised, the call depth is capped at ``MAX_CALL_DEPTH`` and a callee that
is already on the call stack is not followed. At most ``MAX_PATHS`` different ``via`` paths are
kept between the same two endpoints: the number of paths grows exponentially with branching while
the endpoints stay the same.
"""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, replace
from typing import Protocol

from sqlglot.tokenizer_core import Token, TokenType

from noesis_lineage.parse.columns import (
    KIND_RANK,
    MAX_VIA,
    CallArg,
    CallSite,
    ColumnEdgeOut,
    ColumnOrigin,
    ParamOut,
    PendingOut,
    Src,
)
from noesis_lineage.parse.pg_splitter import tokenize_pg
from noesis_lineage.parse.proc_splitter import tokenize_proc
from noesis_lineage.parse.splitter import SplitError, read_name, tokenize
from noesis_lineage.parse.statements import Parts

MAX_CALL_DEPTH = 8
MAX_PATHS = 8
CYCLE_BUDGET = 2_000  # callee visits inside one group of mutually recursive modules
MAX_PENDING_DEPTH = 32  # OUT value of a call fed into the next call, and so on
_BARE_VAR = re.compile(r"^\s*[@:]?[A-Za-z_][\w$]*\s*$")


def tokenize_for(flavour: str, text: str) -> list[Token]:
    if flavour == "tsql":
        return tokenize(text)
    if flavour == "postgres":
        return tokenize_pg(text)
    return tokenize_proc(text, flavour)


def _kw(tok: Token) -> str:
    if tok.token_type in (TokenType.IDENTIFIER, TokenType.STRING, TokenType.NATIONAL_STRING):
        return ""
    return tok.text.upper()


def _split_top(toks: Sequence[Token]) -> list[list[Token]]:
    items: list[list[Token]] = [[]]
    depth = 0
    for t in toks:
        if t.token_type is TokenType.L_PAREN:
            depth += 1
        elif t.token_type is TokenType.R_PAREN:
            depth = max(0, depth - 1)
        if t.token_type is TokenType.COMMA and depth == 0:
            items.append([])
            continue
        items[-1].append(t)
    return [i for i in items if i]


def _matching(toks: Sequence[Token], start: int) -> int:
    depth = 0
    for i in range(start, len(toks)):
        if toks[i].token_type is TokenType.L_PAREN:
            depth += 1
        elif toks[i].token_type is TokenType.R_PAREN:
            depth -= 1
            if depth == 0:
                return i
    return len(toks)


def _slice(text: str, toks: Sequence[Token]) -> str:
    return text[toks[0].start : toks[-1].end + 1] if toks else ""


# -- variable keys ----------------------------------------------------------------------------
def var_display(parts: Sequence[str]) -> str | None:
    """The name of a single-part variable as written, else None."""
    if len(parts) != 1 or not parts[0]:
        return None
    return parts[0]


def var_key_of(display: str) -> str:
    return display.lstrip(":").lower()


# -- binding map ------------------------------------------------------------------------------
class FlowState:
    """Per-module variable bindings; implements ``columns.VarScope``."""

    def __init__(self, module_id: str) -> None:
        self.module_id = module_id
        self.bindings: dict[str, list[ColumnOrigin]] = {}
        self.names: dict[str, str] = {}
        self.params: list[ParamOut] = []
        self.opaque: set[str] = set()
        self.unknown_hits: list[str] = []
        self._seen: dict[str, set[tuple[object, ...]]] = {}
        self._paths: dict[tuple[object, ...], int] = {}
        # Trigger function rows: ``new`` / ``old`` -> each table they can be, with its columns
        # keyed by lower-case name
        self.records: dict[str, list[tuple[Parts, dict[str, str]]]] = {}

    def set_params(self, params: Sequence[ParamOut]) -> None:
        self.params = list(params)
        for p in params:
            key = var_key_of(p.name)
            self.names[key] = p.name
            if p.mode in {"in", "inout"}:
                self.bindings[key] = [
                    ColumnOrigin(parts=(), column=p.name, kind="direct", param=True)
                ]

    # VarScope
    def has(self, name: str) -> bool:
        return name in self.names or bool(self._record_origins(name))

    def _record_origins(self, name: str) -> list[ColumnOrigin]:
        """Origins of ``new.col``: that column of each table the trigger function is bound to."""
        record, dot, column = name.partition(".")
        if not dot or record not in self.records:
            return []
        out: list[ColumnOrigin] = []
        for parts, columns in self.records[record]:
            known = columns.get(column)
            if known is not None or not columns:
                out.append(self._record_origin(record, parts, known or column))
        return out

    def _record_origin(self, record: str, parts: Parts, column: str) -> ColumnOrigin:
        via = (f"{self.module_id}:{record.upper()}",)
        return ColumnOrigin(parts=parts, column=column, kind="direct", via=via)

    def star(self, name: str) -> list[tuple[str, list[ColumnOrigin]]]:
        """``NEW.*`` by position; every bound table contributes its own column list."""
        items: list[tuple[str, list[ColumnOrigin]]] = []
        for parts, columns in self.records.get(name, ()):
            for i, column in enumerate(columns.values()):
                if i == len(items):
                    items.append((column, []))
                items[i][1].append(self._record_origin(name, parts, column))
        return items

    def read(self, name: str) -> list[ColumnOrigin]:
        if name in self.opaque:
            self.unknown_hits.append(name)
        hop = f"{self.module_id}:{self.names.get(name, name)}"
        out: list[ColumnOrigin] = self._record_origins(name)
        for o in self.bindings.get(name, []):
            if o.param and not o.via and o.column.lower() == name:
                out.append(o)  # the parameter itself: no hop
            elif hop in o.via:
                out.append(o)  # ``SET @v = @v + ...``: already passed through this variable
            else:
                out.append(replace(o, via=(*o.via, hop)[:MAX_VIA]))
        return out

    def declare(self, display: str) -> None:
        self.names.setdefault(var_key_of(display), display)

    def assign(self, display: str, origins: Sequence[ColumnOrigin]) -> None:
        key = var_key_of(display)
        self.names.setdefault(key, display)
        existing = self.bindings.setdefault(key, [])
        seen = self._seen.setdefault(key, set())
        for o in origins:
            pending = (id(o.pending.site), o.pending.index) if o.pending is not None else None
            endpoint = (o.parts, o.column.lower(), o.param, pending)
            path = (*endpoint, o.kind, o.via)
            used = self._paths.get((key, *endpoint), 0)
            if path in seen or used >= MAX_PATHS:
                continue
            seen.add(path)
            self._paths[(key, *endpoint)] = used + 1
            existing.append(o)

    def mark_opaque(self, display: str) -> None:
        key = var_key_of(display)
        self.names.setdefault(key, display)
        self.opaque.add(key)

    def out_param_sources(self) -> list[tuple[ParamOut, ColumnOrigin]]:
        """Assigned origins of OUT / INOUT parameters (the parameter's own seed is skipped)."""
        res: list[tuple[ParamOut, ColumnOrigin]] = []
        for p in self.params:
            if p.mode not in {"out", "inout"}:
                continue
            key = var_key_of(p.name)
            for o in self.bindings.get(key, []):
                if o.param and not o.via and o.column.lower() == key:
                    continue
                res.append((p, o))
        return res


# -- statement parsing --------------------------------------------------------------------------
@dataclass(frozen=True, slots=True)
class Assignment:
    name: str
    rhs: str | None  # None: declared without a value


def parse_set(text: str, flavour: str) -> list[Assignment]:
    """``SET @v = expr`` (T-SQL) and ``SET a = x, @b = y`` (MySQL, Snowflake)."""
    toks = tokenize_for(flavour, text)
    if not toks or _kw(toks[0]) != "SET":
        return []
    out: list[Assignment] = []
    items = [toks[1:]] if flavour == "tsql" else _split_top(toks[1:])
    for item in items:
        parts, j = read_name(item, 0)
        name = var_display(parts)
        if name is None or name.startswith("@@"):
            continue
        if flavour == "tsql" and not name.startswith("@"):
            continue
        if j < len(item) and item[j].token_type in (
            TokenType.PLUS,
            TokenType.DASH,
            TokenType.STAR,
            TokenType.SLASH,
            TokenType.MOD,
        ):
            j += 1  # compound assignment: the union binding makes it equivalent
        if j < len(item) and item[j].token_type in (TokenType.EQ, TokenType.COLON_EQ):
            out.append(Assignment(name, _slice(text, item[j + 1 :])))
    return out


def parse_assign(text: str, flavour: str) -> Assignment | None:
    """``v := expr``, ``LET v := expr`` and declarations ``name type [:= | DEFAULT] expr``."""
    toks = tokenize_for(flavour, text)
    if toks and _kw(toks[0]) in {"LET", "DECLARE"}:
        toks = toks[1:]
    if not toks:
        return None
    parts, j = read_name(toks, 0)
    name = var_display(parts)
    if name is None:
        return None
    depth = 0
    for k in range(j, len(toks)):
        t = toks[k]
        if t.token_type is TokenType.L_PAREN:
            depth += 1
        elif t.token_type is TokenType.R_PAREN:
            depth -= 1
        elif depth == 0 and (t.token_type is TokenType.COLON_EQ or _kw(t) == "DEFAULT"):
            if _kw(toks[1]) in {"CURSOR", "RESULTSET"} if len(toks) > 1 else False:
                return None
            return Assignment(name, _slice(text, toks[k + 1 :]))
    return Assignment(name, None) if j < len(toks) else None


def parse_declare_tsql(text: str) -> list[Assignment]:
    """``DECLARE @a int = 1, @b varchar(10)`` (cursors and table variables are skipped)."""
    toks = tokenize(text)
    if not toks or _kw(toks[0]) != "DECLARE":
        return []
    out: list[Assignment] = []
    for item in _split_top(toks[1:]):
        parts, j = read_name(item, 0)
        name = var_display(parts)
        if name is None or not name.startswith("@"):
            continue
        words = {_kw(t) for t in item[j:]}
        if words & {"CURSOR", "TABLE"}:
            continue
        depth = 0
        rhs: str | None = None
        for k in range(j, len(item)):
            t = item[k]
            if t.token_type is TokenType.L_PAREN:
                depth += 1
            elif t.token_type is TokenType.R_PAREN:
                depth -= 1
            elif depth == 0 and t.token_type is TokenType.EQ:
                rhs = _slice(text, item[k + 1 :])
                break
        out.append(Assignment(name, rhs))
    return out


_INTO_STOP = frozenset(
    {"FROM", "WHERE", "GROUP", "HAVING", "ORDER", "LIMIT", "UNION", "INTERSECT", "EXCEPT", "WINDOW"}
)


def strip_into(text: str, flavour: str) -> tuple[str, list[str]] | None:
    """Remove a top-level ``[BULK COLLECT] INTO v1, v2`` of a SELECT; return the clean text and
    the variable names. None when there is no INTO of plain variables."""
    try:
        toks = tokenize_for(flavour, text)
    except SplitError:
        return None
    depth = 0
    into_at: int | None = None
    for i, t in enumerate(toks):
        if t.token_type is TokenType.L_PAREN:
            depth += 1
        elif t.token_type is TokenType.R_PAREN:
            depth -= 1
        elif depth == 0:
            word = _kw(t)
            if word == "FROM":
                break
            if word in {"INTO", "BULK COLLECT INTO"}:
                into_at = i
                break
    if into_at is None:
        return None
    j = into_at + 1
    if j < len(toks) and _kw(toks[j]) == "STRICT":
        j += 1
    end = j
    depth = 0
    while end < len(toks):
        t = toks[end]
        if t.token_type is TokenType.L_PAREN:
            depth += 1
        elif t.token_type is TokenType.R_PAREN:
            depth -= 1
        elif depth == 0 and _kw(t) in _INTO_STOP:
            break
        end += 1
    targets = _split_top(toks[j:end])
    names: list[str] = []
    for item in targets:
        probe = item[1:] if item and item[0].token_type is TokenType.COLON else item
        parts, k = read_name(probe, 0)
        name = var_display(parts)
        if name is None or k != len(probe) or name.upper() in {"OUTFILE", "DUMPFILE"}:
            return None
        names.append(name)
    if not names:
        return None
    cut_from = toks[into_at].start
    cut_to = toks[end].start if end < len(toks) else len(text)
    return text[:cut_from] + " " + text[cut_to:], names


@dataclass(frozen=True, slots=True)
class RawArg:
    name: str | None
    text: str
    output: bool


def _arg_from_tokens(item: Sequence[Token], text: str, *, tsql: bool) -> RawArg | None:
    toks = list(item)
    output = False
    if toks and _kw(toks[-1]) in {"OUT", "OUTPUT"} and len(toks) > 1:
        output = True
        toks = toks[:-1]
    if not toks:
        return None
    name: str | None = None
    if tsql:
        parts, j = read_name(toks, 0)
        if (
            parts
            and parts[0].startswith("@")
            and j < len(toks)
            and toks[j].token_type is TokenType.EQ
        ):
            name = parts[0]
            toks = toks[j + 1 :]
    else:
        parts, j = read_name(toks, 0)
        if len(parts) == 1 and j < len(toks) and toks[j].text in {"=>", ":="}:
            name = parts[0]
            toks = toks[j + 1 :]
    if not toks or (len(toks) == 1 and _kw(toks[0]) == "DEFAULT"):
        return None
    return RawArg(name, _slice(text, toks), output)


def exec_args(text: str, toks: Sequence[Token], start: int) -> list[RawArg]:
    """Arguments of ``EXEC proc @p = x, y OUTPUT`` after the name (tokens index ``start``)."""
    rest = list(toks[start:])
    for k, t in enumerate(rest):
        if _kw(t) == "WITH":
            rest = rest[:k]
            break
    out: list[RawArg] = []
    for item in _split_top(rest):
        arg = _arg_from_tokens(item, text, tsql=True)
        out.append(arg if arg is not None else RawArg(None, "", False))
    return out


def call_args(text: str, toks: Sequence[Token], start: int) -> list[RawArg]:
    """Arguments of ``name(a, p => b)``; ``start`` is the index after the name."""
    if start >= len(toks) or toks[start].token_type is not TokenType.L_PAREN:
        return []
    close = _matching(toks, start)
    out: list[RawArg] = []
    for item in _split_top(toks[start + 1 : close]):
        arg = _arg_from_tokens(item, text, tsql=False)
        out.append(arg if arg is not None else RawArg(None, "", False))
    return out


def bare_var_key(text: str, flow: FlowState) -> str | None:
    """The variable key when ``text`` is exactly one known variable."""
    if not _BARE_VAR.match(text):
        return None
    key = var_key_of(text.strip())
    return key if flow.has(key) else None


# -- header parameters ----------------------------------------------------------------------------
_MODE_WORDS = {"IN": "in", "OUT": "out", "INOUT": "inout", "VARIADIC": "in"}
_TYPE_STARTS = {"double", "character", "timestamp", "time", "bit", "national", "interval"}


def _find_kind(toks: Sequence[Token]) -> int | None:
    start = next((i for i, t in enumerate(toks) if _kw(t) in {"CREATE", "ALTER"}), None)
    if start is None:
        return None
    for j in range(start + 1, min(len(toks), start + 24)):
        if _kw(toks[j]) in {"FUNCTION", "PROCEDURE", "PROC"}:
            return j
    return None


def tsql_parameters(definition: str) -> list[ParamOut]:
    try:
        toks = tokenize(definition)
    except SplitError:
        return []
    kind_at = _find_kind(toks)
    if kind_at is None:
        return []
    parts, i = read_name(toks, kind_at + 1)
    if not parts:
        return []
    if i < len(toks) and toks[i].token_type is TokenType.L_PAREN:
        region = toks[i + 1 : _matching(toks, i)]
    else:
        end = i
        depth = 0
        while end < len(toks):
            t = toks[end]
            if t.token_type is TokenType.L_PAREN:
                depth += 1
            elif t.token_type is TokenType.R_PAREN:
                depth -= 1
            elif depth == 0 and _kw(t) in {"AS", "WITH", "FOR", "RETURNS"}:
                break
            end += 1
        region = toks[i:end]
    out: list[ParamOut] = []
    for item in _split_top(region):
        nparts, j = read_name(item, 0)
        if not nparts or not nparts[0].startswith("@"):
            continue
        if j < len(item) and _kw(item[j]) == "AS":
            j += 1
        mode = "inout" if any(_kw(t) in {"OUT", "OUTPUT"} for t in item[j:]) else "in"
        type_toks: list[Token] = []
        depth = 0
        for t in item[j:]:
            if t.token_type is TokenType.L_PAREN:
                depth += 1
            elif t.token_type is TokenType.R_PAREN:
                depth -= 1
            elif depth == 0 and t.token_type is TokenType.EQ:
                break
            elif depth == 0 and _kw(t) in {"OUT", "OUTPUT", "READONLY", "VARYING"}:
                continue
            type_toks.append(t)
        out.append(ParamOut(nparts[0], _slice(definition, type_toks) or None, mode))
    return out


def list_parameters(definition: str, flavour: str) -> list[ParamOut]:
    """Parameters of a ``CREATE FUNCTION|PROCEDURE name(...)`` header (every non-T-SQL dialect)."""
    try:
        toks = tokenize_for(flavour, definition)
    except SplitError:
        return []
    kind_at = _find_kind(toks)
    if kind_at is None:
        return []
    parts, i = read_name(toks, kind_at + 1)
    if not parts or i >= len(toks) or toks[i].token_type is not TokenType.L_PAREN:
        return []
    region = toks[i + 1 : _matching(toks, i)]
    mode_first = flavour in {"postgres", "mysql", "ansi"}
    out: list[ParamOut] = []
    for item in _split_top(region):
        idx = 0
        mode = "in"
        if mode_first:
            while idx < len(item) and _kw(item[idx]) in _MODE_WORDS:
                word = _kw(item[idx])
                mode = "inout" if (mode == "out" and word == "IN") else _MODE_WORDS[word]
                idx += 1
        if idx >= len(item):
            continue
        name_tok = item[idx]
        idx += 1
        if not mode_first:
            while idx < len(item) and _kw(item[idx]) in {"IN", "OUT", "INOUT", "NOCOPY"}:
                word = _kw(item[idx])
                if word == "OUT":
                    mode = (
                        "inout"
                        if mode == "in" and idx > 1 and _kw(item[idx - 1]) == "IN"
                        else "out"
                    )
                elif word == "INOUT":
                    mode = "inout"
                idx += 1
        type_toks: list[Token] = []
        depth = 0
        for t in item[idx:]:
            if t.token_type is TokenType.L_PAREN:
                depth += 1
            elif t.token_type is TokenType.R_PAREN:
                depth -= 1
            elif depth == 0 and (
                t.token_type in (TokenType.EQ, TokenType.COLON_EQ) or _kw(t) == "DEFAULT"
            ):
                break
            type_toks.append(t)
        if flavour == "postgres":
            if not type_toks:
                continue  # unnamed parameter: cannot be referenced
            if name_tok.text.lower() in _TYPE_STARTS and _kw(type_toks[0]) in {
                "PRECISION",
                "VARYING",
                "WITH",
                "WITHOUT",
            }:
                continue
        out.append(ParamOut(name_tok.text, _slice(definition, type_toks) or None, mode))
    return out


# -- call linking ---------------------------------------------------------------------------
class Linkable(Protocol):
    parameters: list[ParamOut]
    call_sites: list[CallSite]
    column_edges: list[ColumnEdgeOut]


def _merge_kind(a: str, b: str) -> str:
    return a if KIND_RANK.get(a, 1) >= KIND_RANK.get(b, 1) else b


def match_param(params: Sequence[ParamOut], arg: CallArg) -> ParamOut | None:
    if arg.name is not None:
        low = arg.name.lower().lstrip(":")
        for p in params:
            if p.name.lower() == low:
                return p
        return None
    return params[arg.position] if 0 <= arg.position < len(params) else None


def _dedupe(edges: Sequence[ColumnEdgeOut]) -> list[ColumnEdgeOut]:
    best: dict[tuple[object, ...], dict[tuple[str, ...], ColumnEdgeOut]] = {}
    crowded = False
    for e in edges:
        ends = (
            e.from_node,
            e.from_col.lower(),
            e.from_role,
            e.to_node,
            e.to_col.lower(),
            e.to_role,
        )
        paths = best.setdefault(ends, {})
        cur = paths.get(e.via)
        if cur is None or KIND_RANK.get(e.kind, 1) > KIND_RANK.get(cur.kind, 1):
            paths[e.via] = e
        crowded = crowded or len(paths) > MAX_PATHS
    if crowded:
        for key, paths in best.items():
            if len(paths) > MAX_PATHS:
                kept = sorted(paths, key=lambda via: (len(via), via))[:MAX_PATHS]
                best[key] = {via: paths[via] for via in kept}
    return [e for paths in best.values() for e in paths.values()]


def _callees(a: Linkable) -> set[str]:
    out: set[str] = set()
    todo: list[CallSite] = list(a.call_sites)
    todo += [e.pending.site for e in a.column_edges if e.pending is not None]
    seen: set[int] = set()
    while todo:
        site = todo.pop()
        if id(site) in seen:
            continue
        seen.add(id(site))
        out.add(site.callee)
        todo += [s.pending.site for arg in site.args for s in arg.sources if s.pending is not None]
    return out


def _call_groups(analyses: Mapping[str, Linkable]) -> dict[str, int]:
    """Module -> number of its strongly connected component (iterative Tarjan)."""
    graph = {m: sorted(c for c in _callees(a) if c in analyses) for m, a in analyses.items()}
    group: dict[str, int] = {}
    index: dict[str, int] = {}
    low: dict[str, int] = {}
    pile: list[str] = []
    for root in graph:
        if root in index:
            continue
        index[root] = low[root] = len(index)
        pile.append(root)
        work = [(root, iter(graph[root]))]
        while work:
            mid, rest = work[-1]
            nxt = next(rest, None)
            if nxt is None:
                work.pop()
                if work:
                    low[work[-1][0]] = min(low[work[-1][0]], low[mid])
                if low[mid] == index[mid]:
                    number = len(group)
                    while True:
                        member = pile.pop()
                        group[member] = number
                        if member == mid:
                            break
            elif nxt not in index:
                index[nxt] = low[nxt] = len(index)
                pile.append(nxt)
                work.append((nxt, iter(graph[nxt])))
            elif nxt not in group:
                low[mid] = min(low[mid], index[nxt])
    return group


class _Linker:
    """``effective(module)``: its column edges with every call it makes followed.

    A result depends on the call stack only through cycles, so it is memoised whenever the
    module is entered from outside its own group of mutually recursive modules."""

    def __init__(self, analyses: Mapping[str, Linkable]) -> None:
        self.analyses = analyses
        self.group = _call_groups(analyses)
        self.memo: dict[str, list[ColumnEdgeOut]] = {}  # not cut by the depth cap
        self.memo_at: dict[tuple[str, int], list[ColumnEdgeOut]] = {}
        self.cuts = 0
        self.budget = CYCLE_BUDGET
        self.over_budget: set[int] = set()  # groups
        self._pending_memo: dict[tuple[int, int], list[Src]] = {}
        self._pending_depth = 0

    def effective(self, mid: str, depth: int, stack: tuple[str, ...]) -> list[ColumnEdgeOut]:
        done = self.memo.get(mid)
        if done is None:
            done = self.memo_at.get((mid, depth))
            if done is not None:
                self.cuts += 1  # stored here because it was cut: the caller is cut too
        entered = not any(self.group[m] == self.group[mid] for m in stack)
        if done is not None and entered:
            return done
        saved = (self.budget, self._pending_memo, self._pending_depth)
        self._pending_memo, self._pending_depth = {}, 0
        if entered:
            self.budget = CYCLE_BUDGET
        a = self.analyses[mid]
        before = self.cuts
        inner = (*stack, mid)
        out: list[ColumnEdgeOut] = []
        for e in a.column_edges:
            if e.pending is None:
                out.append(e)
            else:
                out.extend(self._expand_edge(e, depth, inner))
        for site in a.call_sites:
            out.extend(self._link_site(site, depth, inner))
        result = _dedupe(out)
        self._pending_memo, self._pending_depth = saved[1], saved[2]
        if entered:
            self.budget = saved[0]
            if self.cuts == before:
                self.memo[mid] = result
            else:
                self.memo_at[(mid, depth)] = result
        return result

    def _callee(
        self, callee: str, depth: int, stack: tuple[str, ...]
    ) -> list[ColumnEdgeOut] | None:
        if callee not in self.analyses:
            return None
        if callee in stack or depth + 1 > MAX_CALL_DEPTH:
            self.cuts += 1
            return None
        if any(self.group[m] == self.group[callee] for m in stack):
            if self.budget <= 0:
                self.cuts += 1
                self.over_budget.add(self.group[callee])
                return None
            self.budget -= 1
        return self.effective(callee, depth + 1, stack)

    def _resolve(self, srcs: Sequence[Src], depth: int, stack: tuple[str, ...]) -> list[Src]:
        out: list[Src] = []
        for s in srcs:
            if s.pending is None:
                out.append(s)
            else:
                for r in self._pending(s.pending, depth, stack):
                    out.append(
                        Src(
                            r.node,
                            r.column,
                            r.role,
                            _merge_kind(s.kind, r.kind),
                            (*r.via, *s.via)[:MAX_VIA],
                            s.expression or r.expression,
                        )
                    )
        return out

    def _pending(self, pending: PendingOut, depth: int, stack: tuple[str, ...]) -> list[Src]:
        """Sources of an OUT value; ``stack`` and ``depth`` are fixed while the memo lives."""
        key = (id(pending.site), pending.index)
        done = self._pending_memo.get(key)
        if done is not None:
            return done
        if self._pending_depth >= MAX_PENDING_DEPTH:
            self.cuts += 1
            return []
        self._pending_depth += 1
        try:
            found = self._pending_sources(pending, depth, stack)
        finally:
            self._pending_depth -= 1
        unique: dict[tuple[object, ...], Src] = {}
        paths: dict[tuple[object, ...], int] = {}
        for s in found:
            ends = (s.node, s.column.lower(), s.role)
            if (*ends, s.kind, s.via) in unique or paths.get(ends, 0) >= MAX_PATHS:
                continue
            paths[ends] = paths.get(ends, 0) + 1
            unique[(*ends, s.kind, s.via)] = s
        result = self._pending_memo[key] = list(unique.values())
        return result

    def _pending_sources(
        self, pending: PendingOut, depth: int, stack: tuple[str, ...]
    ) -> list[Src]:
        site = pending.site
        ceff = self._callee(site.callee, depth, stack)
        if ceff is None:
            return []
        params = self.analyses[site.callee].parameters
        p = match_param(params, site.args[pending.index])
        if p is None or p.mode not in {"out", "inout"}:
            return []
        hop = f"{site.callee}:{p.name}"
        res: list[Src] = []
        for ce in ceff:
            if ce.to_node != site.callee or ce.to_role != "parameter":
                continue
            if ce.to_col.lower() != p.name.lower():
                continue
            if ce.from_role == "parameter" and ce.from_node == site.callee:
                for arg in site.args:
                    q = match_param(params, arg)
                    if q is None or q.name.lower() != ce.from_col.lower():
                        continue
                    for s in self._resolve(arg.sources, depth, stack):
                        res.append(
                            Src(
                                s.node,
                                s.column,
                                s.role,
                                _merge_kind(s.kind, ce.kind),
                                (*s.via, f"{site.callee}:{q.name}", *ce.via, hop)[:MAX_VIA],
                                ce.expression or s.expression,
                            )
                        )
            else:
                res.append(
                    Src(
                        ce.from_node,
                        ce.from_col,
                        ce.from_role,
                        ce.kind,
                        (*ce.via, hop)[:MAX_VIA],
                        ce.expression,
                    )
                )
        return res

    def _expand_edge(
        self, e: ColumnEdgeOut, depth: int, stack: tuple[str, ...]
    ) -> list[ColumnEdgeOut]:
        assert e.pending is not None
        out: list[ColumnEdgeOut] = []
        for s in self._pending(e.pending, depth, stack):
            out.append(
                replace(
                    e,
                    from_node=s.node,
                    from_col=s.column,
                    from_role=s.role,
                    kind=_merge_kind(e.kind, s.kind),
                    via=(*s.via, *e.via)[:MAX_VIA],
                    expression=e.expression or s.expression,
                    pending=None,
                )
            )
        return [x for x in out if not _same_endpoint(x)]

    def _link_site(self, site: CallSite, depth: int, stack: tuple[str, ...]) -> list[ColumnEdgeOut]:
        ceff = self._callee(site.callee, depth, stack)
        if ceff is None:
            return []
        params = self.analyses[site.callee].parameters
        out: list[ColumnEdgeOut] = []
        for arg in site.args:
            p = match_param(params, arg)
            if p is None or p.mode == "out":
                continue
            hop = f"{site.callee}:{p.name}"
            for s in self._resolve(arg.sources, depth, stack):
                out.append(
                    ColumnEdgeOut(
                        s.node, s.column, site.callee, p.name, s.kind, s.expression,
                        s.role, "parameter", s.via,
                    )
                )  # fmt: skip
                for e in ceff:
                    if (
                        e.from_role == "parameter"
                        and e.from_node == site.callee
                        and e.from_col.lower() == p.name.lower()
                        and e.to_role == "column"
                    ):
                        out.append(
                            ColumnEdgeOut(
                                s.node, s.column, e.to_node, e.to_col,
                                _merge_kind(s.kind, e.kind), e.expression or s.expression,
                                s.role, "column", (*s.via, hop, *e.via)[:MAX_VIA],
                            )
                        )  # fmt: skip
        return [x for x in out if not _same_endpoint(x)]


def _same_endpoint(e: ColumnEdgeOut) -> bool:
    return (
        e.from_node == e.to_node
        and e.from_col.lower() == e.to_col.lower()
        and e.from_role == e.to_role
    )


def link_calls(analyses: Mapping[str, Linkable]) -> int:
    """Add caller -> callee column edges and resolve OUT values (after every module is read).

    Returns the number of modules in recursive groups too dense to follow completely."""
    if not any(a.call_sites or any(e.pending for e in a.column_edges) for a in analyses.values()):
        return 0
    linker = _Linker(analyses)
    final = {mid: linker.effective(mid, 0, ()) for mid in sorted(analyses)}
    for mid, edges in final.items():
        analyses[mid].column_edges[:] = edges
    return sum(1 for g in linker.group.values() if g in linker.over_budget)
