"""Procedural-body splitting for MySQL / MariaDB, Oracle PL/SQL, Snowflake Scripting and ANSI.

``parse_proc_header`` finds the object kind, name, language and body of a ``CREATE`` text.
``split_body`` turns a body into executable statements: control flow (``IF .. THEN``, loops,
exception handlers, declarations) is unwrapped the way ``pg_splitter`` unwraps PL/pgSQL, cursors
and ``OPEN .. FOR`` queries are kept, ``CALL`` and bare PL/SQL calls become ``CALL`` statements
and dynamic SQL becomes a ``DYNAMIC`` statement unless it is a plain string literal.

Everything works on sqlglot tokens of the dialect, so strings and comments never look like
keywords. Nothing here imports a database driver.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass
from typing import ClassVar

from sqlglot.dialects.dialect import Dialect
from sqlglot.dialects.mysql import MySQL
from sqlglot.dialects.oracle import Oracle
from sqlglot.dialects.snowflake import Snowflake
from sqlglot.tokenizer_core import Token, TokenType

from noesis_lineage.parse.splitter import DML_KINDS, SplitError, Stmt, read_name

PROC_DIALECTS = frozenset({"mysql", "oracle", "snowflake", "ansi"})
SQL_LANGUAGES = frozenset({"sql", "plsql", "scripting"})
_DML = DML_KINDS | {"REPLACE"}
# Statements that need no lineage work; ``_subqueries`` still looks for ``( SELECT ... )``.
BENIGN = frozenset(
    {
        "SET", "COMMIT", "ROLLBACK", "SAVEPOINT", "START", "NULL", "RAISE", "SIGNAL", "RESIGNAL",
        "LEAVE", "ITERATE", "EXIT", "CONTINUE", "GOTO", "CLOSE", "OPEN", "FETCH", "DEALLOCATE",
        "LOCK", "UNLOCK", "USE", "GRANT", "REVOKE", "PRAGMA", "LET", "COMMENT", "DROP", "ALTER",
        "ANALYZE", "FLUSH", "GET", "SHOW", "DESCRIBE", "EXPLAIN", "BREAK", "PRINT",
    }
)  # fmt: skip
_BODY_STARTERS = frozenset(
    {
        "BEGIN", "SELECT", "INSERT", "UPDATE", "DELETE", "RETURN", "CALL", "SET", "IF", "WITH",
        "REPLACE", "CASE", "WHILE", "LOOP", "REPEAT", "DECLARE", "EXECUTE", "PREPARE", "OPEN",
        "FOR", "LEAVE", "SIGNAL", "TRUNCATE", "MERGE", "CREATE", "DROP", "START", "COMMIT",
    }
)  # fmt: skip
_BLOCK_ENDERS = frozenset({"IF", "LOOP", "WHILE", "REPEAT", "FOR", "CASE"})
_STRING_TOKENS = (TokenType.STRING, TokenType.NATIONAL_STRING, TokenType.RAW_STRING)
_LITERAL_DYNAMIC = re.compile(
    r"\s*'((?:[^']|'')*)'\s*(?:USING\b.*|INTO\b.*|RETURNING\b.*)?\Z", re.I | re.S
)


class _MySQLTokenizer(MySQL.Tokenizer):
    COMMANDS: ClassVar[set[TokenType]] = set()
    COMMAND_PREFIX_TOKENS: ClassVar[set[TokenType]] = set()


class _OracleTokenizer(Oracle.Tokenizer):
    COMMANDS: ClassVar[set[TokenType]] = set()
    COMMAND_PREFIX_TOKENS: ClassVar[set[TokenType]] = set()


class _SnowflakeTokenizer(Snowflake.Tokenizer):
    COMMANDS: ClassVar[set[TokenType]] = set()
    COMMAND_PREFIX_TOKENS: ClassVar[set[TokenType]] = set()


_BASE_TOKENIZER = Dialect.get_or_raise("").tokenizer_class


class _AnsiTokenizer(_BASE_TOKENIZER):  # type: ignore[misc, valid-type]
    COMMANDS: ClassVar[set[TokenType]] = set()
    COMMAND_PREFIX_TOKENS: ClassVar[set[TokenType]] = set()


_TOKENIZERS: dict[str, type] = {
    "mysql": _MySQLTokenizer,
    "oracle": _OracleTokenizer,
    "snowflake": _SnowflakeTokenizer,
    "ansi": _AnsiTokenizer,
}


def tokenize_proc(sql: str, dialect: str) -> list[Token]:
    try:
        return list(_TOKENIZERS[dialect]().tokenize(sql))
    except Exception as exc:  # sqlglot raises TokenError and, for odd input, others
        raise SplitError(f"{dialect} tokenizer failed: {type(exc).__name__}") from None


def _kw(tok: Token) -> str:
    """Upper-cased text of an unquoted word, else ''."""
    if tok.token_type is TokenType.IDENTIFIER or tok.token_type in _STRING_TOKENS:
        return ""
    return tok.text.upper()


def _span(src: str, toks: Sequence[Token]) -> str:
    return src[toks[0].start : toks[-1].end + 1]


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


def _find(toks: Sequence[Token], start: int, words: frozenset[str] | set[str]) -> int | None:
    """Index of the first top-level token (outside parentheses and CASE ... END) in ``words``."""
    depth = 0
    case = 0
    for i in range(start, len(toks)):
        tok = toks[i]
        if tok.token_type is TokenType.L_PAREN:
            depth += 1
            continue
        if tok.token_type is TokenType.R_PAREN:
            depth = max(0, depth - 1)
            continue
        if depth:
            continue
        word = _kw(tok)
        if word == "CASE":
            case += 1
        elif word == "END" and case:
            case -= 1
        elif not case and word in words:
            return i
    return None


# -- header ---------------------------------------------------------------------------------
@dataclass(frozen=True, slots=True)
class ProcHeader:
    kind: str  # VIEW | PROCEDURE | FUNCTION
    name: tuple[str, ...]
    language: str  # sql | plsql | scripting | external | <other language>
    body: str
    line_base: int  # lines to add to a token line inside ``body`` to get the definition line
    decl_first: bool  # the body starts in a declaration section (PL/SQL ``IS ... BEGIN``)
    returns_table: bool = False


def _line_at(text: str, offset: int) -> int:
    return text.count("\n", 0, offset)


def _bare_select(definition: str, dialect: str) -> ProcHeader | None:
    tokens = tokenize_proc(definition, dialect)
    if tokens and (
        _kw(tokens[0]) in {"SELECT", "WITH"} or tokens[0].token_type is TokenType.L_PAREN
    ):
        return ProcHeader("VIEW", ("", ""), "sql", definition, 0, False, True)
    return None


def parse_proc_header(definition: str, dialect: str) -> ProcHeader:
    """Kind, name, language and body of a ``CREATE VIEW|PROCEDURE|FUNCTION`` text."""
    bare = _bare_select(definition, dialect)
    if bare is not None:
        return bare
    tokens = tokenize_proc(definition, dialect)
    n = len(tokens)
    start = next((i for i, t in enumerate(tokens) if _kw(t) in {"CREATE", "ALTER"}), None)
    if start is None:
        raise SplitError("no CREATE found in the definition")
    kind_at = next(
        (
            j
            for j in range(start + 1, min(n, start + 24))
            if _kw(tokens[j]) in {"VIEW", "PROCEDURE", "FUNCTION", "PROC"}
        ),
        None,
    )
    if kind_at is None:
        raise SplitError("no VIEW, PROCEDURE or FUNCTION after CREATE")
    word = _kw(tokens[kind_at])
    kind = "PROCEDURE" if word == "PROC" else word
    name, i = read_name(tokens, kind_at + 1)
    if not name:
        raise SplitError(f"could not read the {kind} name")
    if kind == "VIEW":
        depth = 0
        for j in range(i, n):
            if tokens[j].token_type is TokenType.L_PAREN:
                depth += 1
            elif tokens[j].token_type is TokenType.R_PAREN:
                depth -= 1
            elif depth == 0 and _kw(tokens[j]) == "AS":
                return ProcHeader(
                    "VIEW",
                    name,
                    "sql",
                    definition[tokens[j].end + 1 :],
                    _line_at(definition, tokens[j].end + 1),
                    False,
                    True,
                )
        raise SplitError("could not find AS in the view header")
    if i < n and tokens[i].token_type is TokenType.L_PAREN:
        i = _matching(tokens, i) + 1
    return _routine(definition, dialect, tokens, i, kind, name)


def _routine(
    text: str, dialect: str, tokens: list[Token], i: int, kind: str, name: tuple[str, ...]
) -> ProcHeader:
    n = len(tokens)
    depth = 0
    language = "plsql" if dialect == "oracle" else "sql"
    returns_table = False
    for j in range(i, n):
        tok = tokens[j]
        if tok.token_type is TokenType.L_PAREN:
            depth += 1
            continue
        if tok.token_type is TokenType.R_PAREN:
            depth -= 1
            continue
        if depth:
            continue
        word = _kw(tok)
        nxt = _kw(tokens[j + 1]) if j + 1 < n else ""
        if word == "RETURNS" and nxt == "TABLE":
            returns_table = True
        if word == "LANGUAGE" and j + 1 < n:
            language = tokens[j + 1].text.lower()
        if dialect == "oracle":
            if word == "EXTERNAL":
                language = "external"
            if word in {"IS", "AS"}:
                if nxt in {"LANGUAGE", "EXTERNAL"}:
                    other = tokens[j + 2].text.lower() if nxt == "LANGUAGE" else "external"
                    return ProcHeader(kind, name, other, "", 0, False)
                after = tokens[j].end + 1
                return ProcHeader(
                    kind, name, "plsql", text[after:], _line_at(text, after), True, returns_table
                )
        elif dialect == "snowflake":
            if word == "AS" and (j == 0 or _kw(tokens[j - 1]) != "EXECUTE"):
                if j + 1 < n and tokens[j + 1].token_type in _STRING_TOKENS:
                    body_tok = tokens[j + 1]
                    if language == "sql" and re.match(r"\s*(declare|begin)\b", body_tok.text, re.I):
                        language = "scripting"
                    return ProcHeader(
                        kind,
                        name,
                        language,
                        body_tok.text,
                        _line_at(text, body_tok.start),
                        False,
                        returns_table,
                    )
                after = tokens[j].end + 1
                if language == "sql" and nxt in {"BEGIN", "DECLARE"}:
                    language = "scripting"
                return ProcHeader(
                    kind, name, language, text[after:], _line_at(text, after), False, returns_table
                )
        else:  # mysql and ansi: the body starts at the first statement keyword
            if word == "AS" and dialect == "ansi":
                after = tokens[j].end + 1
                return ProcHeader(
                    kind, name, language, text[after:], _line_at(text, after), False, returns_table
                )
            if word in _BODY_STARTERS:
                return ProcHeader(
                    kind,
                    name,
                    language,
                    text[tok.start :],
                    _line_at(text, tok.start),
                    False,
                    returns_table,
                )
    raise SplitError(f"could not find the start of the {kind.lower()} body")


# -- body -----------------------------------------------------------------------------------
@dataclass(slots=True)
class _State:
    in_decl: bool


def _segments(tokens: Sequence[Token]) -> list[list[Token]]:
    out: list[list[Token]] = []
    cur: list[Token] = []
    depth = 0
    for tok in tokens:
        if tok.token_type is TokenType.L_PAREN:
            depth += 1
        elif tok.token_type is TokenType.R_PAREN:
            depth = max(0, depth - 1)
        if tok.token_type is TokenType.SEMICOLON and depth == 0:
            if cur:
                out.append(cur)
            cur = []
            continue
        cur.append(tok)
    if cur:
        out.append(cur)
    return out


def split_body(
    body: str, dialect: str, *, line_base: int = 0, decl_first: bool = False, depth: int = 0
) -> list[Stmt]:
    """Executable statements of a procedural body (``line_base`` shifts the line numbers)."""
    tokens = tokenize_proc(body, dialect)
    state = _State(in_decl=decl_first)
    out: list[Stmt] = []
    for seg in _segments(tokens):
        out.extend(_unwrap(seg, body, dialect, state, line_base, depth))
    return out


def _stmt(kind: str, toks: Sequence[Token], src: str, line_base: int) -> Stmt:
    return Stmt(kind, list(toks), _span(src, toks), max(1, toks[0].line + line_base))


def _select_from(toks: Sequence[Token], src: str, line_base: int) -> list[Stmt]:
    """Statements for a query that starts at ``toks[0]`` (SELECT/WITH or a parenthesised one)."""
    if not toks:
        return []
    if toks[0].token_type is TokenType.L_PAREN:
        close = _matching(toks, 0)
        return _select_from(toks[1:close], src, line_base)
    if _kw(toks[0]) in {"SELECT", "WITH"}:
        return [_stmt("SELECT" if _kw(toks[0]) == "SELECT" else "WITH", toks, src, line_base)]
    return []


def _dynamic(expr: Sequence[Token], dialect: str, depth: int, line: int) -> list[Stmt]:
    """``EXECUTE IMMEDIATE <expr>`` / ``PREPARE s FROM <expr>``: parse a plain literal, else
    report dynamic SQL."""
    literal = len(expr) >= 1 and expr[0].token_type in _STRING_TOKENS
    tail_ok = len(expr) == 1 or (len(expr) > 1 and _kw(expr[1]) in {"USING", "INTO", "RETURNING"})
    if literal and tail_ok and depth < 3:
        text = expr[0].text
        try:
            return split_body(text, dialect, line_base=line - 1, decl_first=False, depth=depth + 1)
        except SplitError:
            pass
    return [
        Stmt(
            "DYNAMIC",
            [],
            "Dynamic SQL is built at run time; the objects it touches are unknown",
            max(1, line),
        )
    ]


def _unwrap(
    seg: list[Token], src: str, dialect: str, state: _State, line_base: int, depth: int
) -> list[Stmt]:
    out: list[Stmt] = []
    i = 0
    n = len(seg)
    sectioned = dialect in {"oracle", "snowflake"}  # DECLARE opens a section that BEGIN closes
    while i < n:
        word = _kw(seg[i])
        # labels: `lbl: LOOP` (MySQL)
        if (
            i + 2 < n
            and seg[i + 1].token_type is TokenType.COLON
            and _kw(seg[i + 2]) in {"LOOP", "WHILE", "REPEAT", "BEGIN", "FOR"}
        ):
            i += 2
            continue
        if word == "BEGIN":
            state.in_decl = False
            if i + 1 < n and _kw(seg[i + 1]) in {"TRANSACTION", "WORK", "NAME"}:
                return out  # BEGIN TRANSACTION
            i += 1
            continue
        if word == "DECLARE" and sectioned:
            state.in_decl = True
            i += 1
            continue
        if word in {"THEN", "LOOP", "ELSE", "DO", "REPEAT", "EXCEPTION"}:
            i += 1
            continue
        if word == "END":
            return out  # END, END IF, END LOOP, END name
        if state.in_decl:
            return out + _declaration(seg[i:], src, line_base)
        if word in {"IF", "ELSIF", "ELSEIF", "WHEN", "WHILE", "UNTIL", "CASE"}:
            stop = {"DO", "LOOP"} if word == "WHILE" else {"THEN"}
            at = _find(seg, i + 1, stop)
            end = at if at is not None else n
            out += _subqueries(seg[i + 1 : end], src, line_base)
            i = end + 1
            continue
        if word == "FOR" and not (i + 1 < n and _kw(seg[i + 1]) == "UPDATE"):
            in_at = _find(seg, i + 1, {"IN"})
            body_at = _find(seg, i + 1, {"LOOP", "DO"})
            if in_at is not None and body_at is not None and in_at < body_at:
                out += _select_from(seg[in_at + 1 : body_at], src, line_base)
            i = (body_at if body_at is not None else n) + 1
            continue
        if word == "FORALL":
            at = _find(seg, i + 1, _DML)
            i = at if at is not None else n
            continue
        if word in {"PROCEDURE", "FUNCTION"} and dialect == "oracle":
            at = _find(seg, i + 1, {"IS", "AS"})
            state.in_decl = True
            i = (at if at is not None else n) + 1
            continue
        break
    if i >= n:
        return out
    rest = seg[i:]
    word = _kw(rest[0])
    line = max(1, rest[0].line + line_base)
    if rest[0].token_type is TokenType.L_PAREN:  # `(SELECT ...)`: a SQL function body
        return [*out, *_select_from(rest, src, line_base)]
    if word in _DML:
        return [*out, _stmt("INSERT" if word == "REPLACE" else word, rest, src, line_base)]
    if word == "DECLARE":  # MySQL / ANSI: cursors and handlers inside BEGIN ... END
        return [*out, *_declaration(rest[1:], src, line_base)]
    if word == "CALL" and len(rest) > 1:
        return [*out, _stmt("CALL", rest[1:], src, line_base)]
    if word == "RETURN":
        return [*out, *_return(rest, src, dialect, line_base)]
    if word in {"EXECUTE", "EXEC"}:
        if len(rest) > 1 and _kw(rest[1]) == "IMMEDIATE":
            return [*out, *_dynamic(rest[2:], dialect, depth, line)]
        if dialect == "mysql":
            return out  # EXECUTE stmt: the PREPARE above already reported the SQL
    elif word == "PREPARE" and dialect == "mysql":
        from_at = _find(rest, 1, {"FROM"})
        expr = rest[from_at + 1 :] if from_at is not None else []
        return [*out, *_dynamic(expr, dialect, depth, line)]
    elif word == "OPEN" and (for_at := _find(rest, 1, {"FOR"})) is not None:
        target = rest[for_at + 1 :]
        if target and (
            _kw(target[0]) in {"SELECT", "WITH"} or target[0].token_type is TokenType.L_PAREN
        ):
            return [*out, *_select_from(target, src, line_base)]
        return [*out, *_dynamic(target, dialect, depth, line)]
    elif word == "CREATE":
        kind = "CREATE_TABLE_AS" if _is_ctas(rest) else "CREATE"
        return [*out, _stmt(kind, rest, src, line_base)]
    if word == "LET" or any(t.token_type is TokenType.COLON_EQ for t in rest[:4]):
        return [*out, *_assignment(rest, src, dialect, line_base)]
    if word in BENIGN:
        extra = [_stmt("ASSIGN", rest, src, line_base)] if word == "SET" else []
        return [*out, *extra, *_subqueries(rest, src, line_base)]
    if dialect == "oracle" and _looks_like_call(rest):
        return [*out, _stmt("CALL", rest, src, line_base)]
    return [*out, _stmt(word or rest[0].text.upper(), rest, src, line_base)]


def _looks_like_call(toks: Sequence[Token]) -> bool:
    """``name``, ``pkg.name`` or ``schema.pkg.name`` optionally followed by ``( ... )``."""
    parts, i = read_name(toks, 0)
    if not parts:
        return False
    if i >= len(toks):
        return True
    return toks[i].token_type is TokenType.L_PAREN and _matching(toks, i) == len(toks) - 1


def _is_ctas(rest: Sequence[Token]) -> bool:
    return "TABLE" in [_kw(t) for t in rest[:8]] and "AS" in [_kw(t) for t in rest]


def _return(rest: Sequence[Token], src: str, dialect: str, line_base: int) -> list[Stmt]:
    if len(rest) == 1:
        return []
    body = rest[1:]
    if _kw(body[0]) == "TABLE" and len(body) > 1:  # Snowflake: RETURN TABLE(res_set)
        close = _matching(body, 1)
        return _select_from(body[2:close], src, line_base)
    if _kw(body[0]) in {"SELECT", "WITH"} or body[0].token_type is TokenType.L_PAREN:
        return _select_from(body, src, line_base)
    if any(t.token_type is TokenType.L_PAREN for t in body):
        return [Stmt("SELECT", [], "SELECT " + _span(src, body), max(1, body[0].line + line_base))]
    return []


def _assignment(rest: Sequence[Token], src: str, dialect: str, line_base: int) -> list[Stmt]:
    """``v := expr``, ``LET v := expr`` and ``LET c CURSOR FOR select``."""
    cursor = _find(rest, 0, {"CURSOR"})
    if cursor is not None and (for_at := _find(rest, cursor, {"FOR"})) is not None:
        return _select_from(rest[for_at + 1 :], src, line_base)
    eq = next((k for k, t in enumerate(rest) if t.token_type is TokenType.COLON_EQ), None)
    rhs = rest[eq + 1 :] if eq is not None else []
    if not rhs:
        return []
    assign = _stmt("ASSIGN", rest, src, line_base)
    subs = _subqueries(rhs, src, line_base)
    if subs:
        return [assign, *subs]
    if dialect == "oracle" and any(t.token_type is TokenType.L_PAREN for t in rhs):
        # a function call on the right (`v := pkg.fn(x)`): read it as a SELECT of the call
        return [
            assign,
            Stmt("SELECT", [], "SELECT " + _span(src, rhs), max(1, rhs[0].line + line_base)),
        ]
    return [assign]


def _subqueries(toks: Sequence[Token], src: str, line_base: int) -> list[Stmt]:
    """Parse ``( SELECT ... )`` groups inside a condition or expression."""
    out: list[Stmt] = []
    i = 0
    n = len(toks)
    while i < n:
        if (
            toks[i].token_type is TokenType.L_PAREN
            and i + 1 < n
            and _kw(toks[i + 1]) in {"SELECT", "WITH"}
        ):
            close = _matching(toks, i)
            inner = toks[i + 1 : close]
            if inner:
                out.append(_stmt(_kw(inner[0]), inner, src, line_base))
            i = close + 1
        else:
            i += 1
    return out


def _declaration(toks: Sequence[Token], src: str, line_base: int) -> list[Stmt]:
    """A declaration item: only cursors and result sets carry queries."""
    for word in ("CURSOR", "RESULTSET"):
        at = _find(toks, 0, {word})
        if at is None:
            continue
        marker = _find(toks, at, {"IS", "FOR", "DEFAULT"})
        if marker is None:
            marker = next(
                (k for k in range(at, len(toks)) if toks[k].token_type is TokenType.COLON_EQ),
                None,
            )
        if marker is not None:
            return _select_from(toks[marker + 1 :], src, line_base)
    has_default = any(
        t.token_type is TokenType.COLON_EQ or _kw(t) == "DEFAULT" for t in toks[1:]
    ) and _kw(toks[0]) not in {"CONTINUE", "EXIT", "UNDO", "HANDLER", "CONDITION"}
    head = [_stmt("ASSIGN", toks, src, line_base)] if toks and has_default else []
    return [*head, *_subqueries(toks, src, line_base)]


# -- script splitting (Snowflake and ANSI; MySQL and PL/SQL have their own splitters) ----------
def split_script_blocks(text: str, dialect: str) -> list[tuple[int, str]]:
    """Split a script on top-level semicolons, keeping ``BEGIN ... END`` bodies whole.

    Returns ``(line, statement text)``. ``$$`` bodies are single tokens, so their semicolons
    never split."""
    tokens = tokenize_proc(text, dialect)
    out: list[tuple[int, str]] = []
    cur: list[Token] = []
    paren = 0
    blocks = 0
    case = 0
    pending_declare = False
    skip = False
    for idx, tok in enumerate(tokens):
        word = _kw(tok)
        if skip:  # the CASE of `END CASE`
            skip = False
            cur.append(tok)
            continue
        nxt = _kw(tokens[idx + 1]) if idx + 1 < len(tokens) else ""
        if tok.token_type is TokenType.L_PAREN:
            paren += 1
        elif tok.token_type is TokenType.R_PAREN:
            paren = max(0, paren - 1)
        elif paren == 0:
            if word == "DECLARE" and not cur:
                pending_declare = True
            elif word == "CASE":
                case += 1
            elif word == "END":
                if nxt in _BLOCK_ENDERS - {"CASE"}:
                    pass
                elif nxt == "CASE" or case:
                    case = max(0, case - 1)
                    skip = nxt == "CASE"
                elif blocks:
                    blocks -= 1
            elif word == "BEGIN" and nxt not in {"TRANSACTION", "WORK", "NAME"}:
                after_as = bool(cur) and _kw(cur[-1]) in {"AS", "IS"}
                if nxt not in {";", ""} or after_as or pending_declare:
                    blocks += 1
                    pending_declare = False
        if tok.token_type is TokenType.SEMICOLON and paren == 0 and blocks == 0:
            if pending_declare:
                cur.append(tok)
                continue
            if cur:
                out.append((cur[0].line, text[cur[0].start : cur[-1].end + 1]))
            cur = []
            continue
        cur.append(tok)
    if cur:
        out.append((cur[0].line, text[cur[0].start : cur[-1].end + 1]))
    return out
