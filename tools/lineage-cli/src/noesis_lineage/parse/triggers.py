"""``CREATE TRIGGER`` headers (T-SQL and PostgreSQL) and PostgreSQL ``pg_trigger`` flags."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

from sqlglot.tokenizer_core import Token, TokenType

from noesis_lineage.parse.splitter import SplitError, is_keyword, read_name, upper

EVENT_ORDER = ("insert", "update", "delete", "truncate")
_EVENTS = {e.upper(): e for e in EVENT_ORDER}
_TSQL_TIMING = {"FOR": "after", "AFTER": "after", "INSTEAD": "instead_of"}
_PG_TIMING = {"BEFORE": "before", "AFTER": "after", "INSTEAD": "instead_of"}
# pg_trigger.tgtype bits (src/include/catalog/pg_trigger.h)
_PG_BEFORE, _PG_INSTEAD = 1 << 1, 1 << 6
_PG_EVENT_BITS = {"insert": 1 << 2, "delete": 1 << 3, "update": 1 << 4, "truncate": 1 << 5}


class NotATableTrigger(SplitError):
    """A DDL, logon or server trigger: it has no parent table."""


@dataclass(frozen=True, slots=True)
class TriggerHeader:
    name: tuple[str, ...]
    table: tuple[str, ...]
    timing: str  # before | after | instead_of
    events: tuple[str, ...]
    encrypted: bool = False
    function: tuple[str, ...] = ()  # PostgreSQL only
    old_table: str | None = None  # REFERENCING OLD TABLE AS ...
    new_table: str | None = None


def pg_trigger_flags(tgtype: int) -> tuple[str, tuple[str, ...]]:
    """``(timing, events)`` of a ``pg_trigger.tgtype`` value."""
    timing = "before" if tgtype & _PG_BEFORE else "instead_of" if tgtype & _PG_INSTEAD else "after"
    return timing, tuple(e for e in EVENT_ORDER if tgtype & _PG_EVENT_BITS[e])


def _start(tokens: Sequence[Token]) -> int:
    for i, tok in enumerate(tokens):
        if is_keyword(tok, "TRIGGER"):
            return i + 1
        if is_keyword(tok, "ON"):
            break
    raise SplitError("no TRIGGER keyword found")


def _is(tokens: Sequence[Token], i: int, word: str) -> bool:
    return i < len(tokens) and is_keyword(tokens[i], word)


def parse_tsql_trigger(tokens: Sequence[Token]) -> TriggerHeader:
    """``CREATE|ALTER TRIGGER name ON table [WITH ...] FOR|AFTER|INSTEAD OF events ... AS``."""
    n = len(tokens)
    name, i = read_name(tokens, _start(tokens))
    if not name or not _is(tokens, i, "ON"):
        raise SplitError("trigger name or ON missing")
    i += 1
    if _is(tokens, i, "DATABASE") or (_is(tokens, i, "ALL") and _is(tokens, i + 1, "SERVER")):
        raise NotATableTrigger("DDL trigger")
    table, i = read_name(tokens, i)
    if not table:
        raise SplitError("trigger table missing")
    encrypted = False
    while i < n and upper(tokens[i]) not in _TSQL_TIMING:
        if _is(tokens, i, "AS") and not is_keyword(tokens[i - 1], "EXECUTE"):
            raise SplitError("trigger timing missing")
        encrypted = encrypted or _is(tokens, i, "ENCRYPTION")
        i += 1
    if i >= n:
        raise SplitError("trigger timing missing")
    timing = _TSQL_TIMING[upper(tokens[i])]
    events: set[str] = set()
    while i < n and not _is(tokens, i, "AS"):
        event = _EVENTS.get(upper(tokens[i]))
        if event is not None:
            events.add(event)
        i += 1
    if not events:
        raise SplitError("trigger events missing")
    return TriggerHeader(
        name, table, timing, tuple(e for e in EVENT_ORDER if e in events), encrypted
    )


def parse_pg_trigger(tokens: Sequence[Token]) -> TriggerHeader:
    """``CREATE TRIGGER name BEFORE|AFTER|INSTEAD OF events ON table ... EXECUTE FUNCTION f()``."""
    n = len(tokens)
    name, i = read_name(tokens, _start(tokens))
    if not name or i >= n or upper(tokens[i]) not in _PG_TIMING:
        raise SplitError("trigger name or timing missing")
    timing = _PG_TIMING[upper(tokens[i])]
    i += 1
    events: set[str] = set()
    expect = True  # an event only follows the timing or OR; `UPDATE OF delete` names a column
    while i < n and not _is(tokens, i, "ON"):
        event = _EVENTS.get(upper(tokens[i]))
        if event is not None and expect:
            events.add(event)
            expect = False
        elif _is(tokens, i, "OR"):
            expect = True
        i += 1
    table, i = read_name(tokens, i + 1)
    if not table or not events:
        raise SplitError("trigger table or events missing")
    names: dict[str, str] = {}
    depth = 0
    while i < n:
        tok = tokens[i]
        if tok.token_type is TokenType.L_PAREN:
            depth += 1
        elif tok.token_type is TokenType.R_PAREN:
            depth -= 1
        elif depth == 0:
            if upper(tok) in {"OLD", "NEW"} and _is(tokens, i + 1, "TABLE"):
                at = i + 3 if _is(tokens, i + 2, "AS") else i + 2
                if at < n:
                    names[upper(tok)] = tokens[at].text
            elif _is(tokens, i, "EXECUTE"):
                function, _ = read_name(tokens, i + 2)
                if function:
                    return TriggerHeader(
                        name,
                        table,
                        timing,
                        tuple(e for e in EVENT_ORDER if e in events),
                        function=function,
                        old_table=names.get("OLD"),
                        new_table=names.get("NEW"),
                    )
        i += 1
    raise SplitError("trigger function missing")
