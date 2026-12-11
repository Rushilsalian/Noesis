"""PL/SQL script and package splitting.

* ``split_plsql_script``: SQL*Plus style scripts. A ``/`` on a line of its own ends a PL/SQL unit
  (``CREATE [OR REPLACE] PROCEDURE|FUNCTION|PACKAGE [BODY]|TRIGGER|TYPE [BODY]``, ``DECLARE`` and
  ``BEGIN`` blocks), whose inner semicolons do not split it; every other statement ends at ``;``.
* ``split_package_body``: the procedures and functions of a ``PACKAGE BODY``. Each becomes its own
  module named ``[schema].[pkg.proc]``; forward declarations are skipped.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass

from sqlglot.tokenizer_core import Token, TokenType

from noesis_lineage.parse.proc_splitter import _kw, tokenize_proc
from noesis_lineage.parse.splitter import SplitError, read_name

_UNIT_OBJECTS = frozenset({"PROCEDURE", "FUNCTION", "PACKAGE", "TRIGGER", "TYPE", "LIBRARY"})
_CREATE_MODIFIERS = frozenset({"OR", "REPLACE", "EDITIONABLE", "NONEDITIONABLE"})
_ENDERS = frozenset({"IF", "LOOP", "WHILE", "FOR"})


def _slash_offsets(text: str) -> set[int]:
    """Character offsets of ``/`` characters that sit alone on their line."""
    return {m.start(1) for m in re.finditer(r"^[ \t]*(/)[ \t]*$", text, re.MULTILINE)}


def _starts_unit(tokens: Sequence[Token], i: int) -> bool:
    word = _kw(tokens[i])
    if word in {"DECLARE", "BEGIN"}:
        return True
    if word != "CREATE":
        return False
    j = i + 1
    while j < len(tokens) and _kw(tokens[j]) in _CREATE_MODIFIERS:
        j += 1
    return j < len(tokens) and _kw(tokens[j]) in _UNIT_OBJECTS


def split_plsql_script(text: str) -> list[tuple[int, str]]:
    """``(line, statement text)`` pairs of an Oracle script."""
    tokens = tokenize_proc(text, "oracle")
    slashes = _slash_offsets(text)
    out: list[tuple[int, str]] = []
    cur: list[Token] = []
    unit = False
    paren = 0

    def flush() -> None:
        nonlocal cur, unit
        if cur:
            out.append((cur[0].line, text[cur[0].start : cur[-1].end + 1]))
        cur = []
        unit = False

    for i, tok in enumerate(tokens):
        if tok.token_type is TokenType.SLASH and tok.start in slashes:
            flush()
            continue
        if not cur and _starts_unit(tokens, i):
            unit = True
        if tok.token_type is TokenType.L_PAREN:
            paren += 1
        elif tok.token_type is TokenType.R_PAREN:
            paren = max(0, paren - 1)
        if tok.token_type is TokenType.SEMICOLON and paren == 0 and not unit:
            flush()
            continue
        cur.append(tok)
    flush()
    return out


@dataclass(frozen=True, slots=True)
class Subprogram:
    name: str
    kind: str  # P | FN
    text: str  # PROCEDURE name ... END name;  (no CREATE)
    line: int  # 1-based line of the PROCEDURE/FUNCTION keyword in the package text


def _header_end(tokens: Sequence[Token], i: int) -> tuple[int, str]:
    """Index and word (IS, AS or ;) that ends the header of the subprogram at ``i``."""
    depth = 0
    for j in range(i + 1, len(tokens)):
        tok = tokens[j]
        if tok.token_type is TokenType.L_PAREN:
            depth += 1
        elif tok.token_type is TokenType.R_PAREN:
            depth -= 1
        elif depth == 0:
            if tok.token_type is TokenType.SEMICOLON:
                return j, ";"
            if _kw(tok) in {"IS", "AS"}:
                return j, _kw(tok)
    return len(tokens), ""


def split_package_body(text: str) -> tuple[tuple[str, ...], list[Subprogram]]:
    """Package name parts and its subprograms. Raises :class:`SplitError` for anything else."""
    tokens = tokenize_proc(text, "oracle")
    n = len(tokens)
    at = next(
        (k for k in range(n - 1) if _kw(tokens[k]) == "PACKAGE" and _kw(tokens[k + 1]) == "BODY"),
        None,
    )
    if at is None:
        raise SplitError("not a PACKAGE BODY")
    name, i = read_name(tokens, at + 2)
    if not name:
        raise SplitError("could not read the package name")
    end_at, word = _header_end(tokens, i - 1)
    if word not in {"IS", "AS"}:
        raise SplitError("could not find IS/AS in the package body header")
    subs: list[Subprogram] = []
    i = end_at + 1
    while i < n:
        word = _kw(tokens[i])
        prev = _kw(tokens[i - 1]) if i else ""
        starts = tokens[i - 1].token_type is TokenType.SEMICOLON or prev in {"IS", "AS"}
        if word in {"PROCEDURE", "FUNCTION"} and starts:
            sub_name, _ = read_name(tokens, i + 1)
            stop, kind_word = _header_end(tokens, i)
            if not sub_name or kind_word == "":
                break
            if kind_word == ";":  # forward declaration
                i = stop + 1
                continue
            end = _body_end(tokens, stop + 1)
            if end is None:
                raise SplitError(f"could not find the end of {sub_name[-1]}")
            subs.append(
                Subprogram(
                    sub_name[-1],
                    "P" if word == "PROCEDURE" else "FN",
                    text[tokens[i].start : tokens[end].end + 1],
                    tokens[i].line,
                )
            )
            i = end + 1
            continue
        if word == "BEGIN":  # the package initialisation block
            break
        i += 1
    return name, subs


def _body_end(tokens: Sequence[Token], i: int) -> int | None:
    """Index of the ``;`` that ends a subprogram whose body starts at ``i`` (after IS/AS)."""
    n = len(tokens)
    need = 1  # BEGINs still owed: one for the subprogram plus one per nested subprogram
    begins = 0
    blocks = 0
    case = 0
    j = i
    while j < n:
        word = _kw(tokens[j])
        nxt = _kw(tokens[j + 1]) if j + 1 < n else ""
        prev_tok = tokens[j - 1]
        if (
            word in {"PROCEDURE", "FUNCTION"}
            and blocks == 0
            and begins < need
            and (prev_tok.token_type is TokenType.SEMICOLON or _kw(prev_tok) in {"IS", "AS"})
        ):
            stop, kind_word = _header_end(tokens, j)
            if kind_word in {"IS", "AS"}:
                need += 1
            j = stop
        elif word == "CASE":
            case += 1
        elif word == "BEGIN":
            begins += 1
            blocks += 1
        elif word == "END":
            if nxt in _ENDERS:
                pass
            elif nxt == "CASE" or case:
                case = max(0, case - 1)
                if nxt == "CASE":
                    j += 1  # `END CASE`: the CASE that follows closes, it does not open
            else:
                blocks -= 1
                if blocks <= 0 and begins >= need:
                    k = j + 1
                    while k < n and tokens[k].token_type is not TokenType.SEMICOLON:
                        k += 1
                    return k if k < n else n - 1
        j += 1
    return None
