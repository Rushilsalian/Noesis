"""Token-level T-SQL splitting.

* ``split_batches``  : ``GO`` batch separator for scripts.
* ``parse_header``   : strip ``CREATE/ALTER ... AS`` from a module definition.
* ``split_statements``: walk BEGIN/END, IF/ELSE, WHILE, TRY/CATCH, DECLARE, cursors and emit
  statements (each one DML statement, EXEC, or a control statement the analyser can ignore).

Everything works on sqlglot tokens (tsql dialect) so strings, comments and bracketed
identifiers never look like keywords.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass
from typing import ClassVar

from sqlglot.dialects.tsql import TSQL
from sqlglot.tokenizer_core import Token, TokenType

DML_KINDS = frozenset({"SELECT", "INSERT", "UPDATE", "DELETE", "MERGE", "WITH", "TRUNCATE"})

_STATEMENT_STARTS = frozenset(
    {
        "SELECT", "INSERT", "UPDATE", "DELETE", "MERGE", "WITH", "EXEC", "EXECUTE", "DECLARE",
        "SET", "IF", "ELSE", "WHILE", "BEGIN", "END", "RETURN", "RAISERROR", "THROW", "PRINT",
        "COMMIT", "ROLLBACK", "SAVE", "OPEN", "CLOSE", "DEALLOCATE", "FETCH", "DROP", "CREATE",
        "ALTER", "TRUNCATE", "USE", "GOTO", "BREAK", "CONTINUE", "WAITFOR", "GRANT", "DENY",
        "REVOKE", "KILL", "DBCC", "BACKUP", "RESTORE", "BULK", "ENABLE", "DISABLE",
        "RECONFIGURE", "CHECKPOINT", "SETUSER", "UPDATE_STATISTICS",
    }
)  # fmt: skip

_PLAIN_NEW = _STATEMENT_STARTS - {
    "SELECT", "INSERT", "UPDATE", "DELETE", "MERGE", "WITH", "EXEC", "EXECUTE", "SET", "IF",
    "END", "FETCH",
}  # fmt: skip

_NAME_RE = re.compile(r"^[A-Za-z_][\w$]*$")
_NOT_KEYWORD_AFTER = frozenset({TokenType.DOT, TokenType.HASH, TokenType.PARAMETER})
_STRING_TYPES = frozenset({TokenType.STRING, TokenType.NATIONAL_STRING})


@dataclass(slots=True)
class Stmt:
    kind: str  # upper-case first word; EXECUTE is normalised to EXEC
    tokens: list[Token]
    text: str
    line: int


@dataclass(frozen=True, slots=True)
class Batch:
    text: str
    first_line: int


@dataclass(frozen=True, slots=True)
class Header:
    object_kind: str  # VIEW | PROCEDURE | FUNCTION | TRIGGER
    name: tuple[str, ...]
    body_start: int  # index of the first body token
    encrypted: bool
    returns_table: bool  # inline TVF
    returns_table_var: bool  # multi-statement TVF


@dataclass(frozen=True, slots=True)
class ScriptModule:
    schema: str
    name: str
    type_code: str
    definition: str | None


class SplitError(Exception):
    """The module text could not be tokenised or its header understood."""


class _TsqlTokenizer(TSQL.Tokenizer):
    """sqlglot's tsql tokenizer lumps the rest of a statement after ``;END``/``;FETCH`` into one
    string token (its "command" mode), which would hide statements in legacy code. Turn it off."""

    COMMANDS: ClassVar[set[TokenType]] = set()
    COMMAND_PREFIX_TOKENS: ClassVar[set[TokenType]] = set()


def tokenize(sql: str) -> list[Token]:
    try:
        return list(_TsqlTokenizer().tokenize(sql))
    except Exception as exc:  # sqlglot raises TokenError and, for odd input, others
        raise SplitError(f"tokenizer failed: {type(exc).__name__}") from None


def upper(tok: Token) -> str:
    return tok.text.upper()


def is_keyword(tok: Token, word: str) -> bool:
    """True for an unquoted token whose text equals ``word`` (case-insensitive)."""
    return (
        tok.token_type is not TokenType.IDENTIFIER
        and tok.token_type not in _STRING_TYPES
        and (tok.text.upper() == word)
    )


def is_string(tok: Token) -> bool:
    return tok.token_type in _STRING_TYPES


def is_name_token(tok: Token) -> bool:
    if tok.token_type is TokenType.IDENTIFIER:
        return True
    return tok.token_type not in _STRING_TYPES and bool(_NAME_RE.match(tok.text))


def read_name(tokens: Sequence[Token], i: int) -> tuple[tuple[str, ...], int]:
    """Read ``a.b.c`` / ``db..t`` / ``#t`` / ``@v`` starting at ``i``.

    Returns (parts, next index); empty parts when no name starts here.
    """
    parts: list[str] = []
    n = len(tokens)
    while i < n:
        j = i
        prefix = ""
        while j < n and tokens[j].token_type in (TokenType.HASH, TokenType.PARAMETER):
            prefix += tokens[j].text
            j += 1
        if prefix:
            if j < n and is_name_token(tokens[j]) and tokens[j].start == tokens[j - 1].end + 1:
                parts.append(prefix + tokens[j].text)
                i = j + 1
            else:
                break
        elif is_name_token(tokens[i]):
            parts.append(tokens[i].text)
            i += 1
        else:
            break
        if i < n and tokens[i].token_type is TokenType.DOT:
            i += 1
            while i < n and tokens[i].token_type is TokenType.DOT:  # db..table
                parts.append("")
                i += 1
            continue
        break
    return tuple(parts), i


def _scan_line_state(line: str, in_comment: bool, in_string: bool) -> tuple[bool, bool]:
    """Track block-comment and string state across a line; ``--`` comments end the scan."""
    i, n = 0, len(line)
    while i < n:
        two = line[i : i + 2]
        if in_comment:
            if two == "*/":
                in_comment = False
                i += 1
        elif in_string:
            if line[i] == "'":
                if two == "''":
                    i += 1  # escaped quote
                else:
                    in_string = False
        elif two == "--":
            break
        elif two == "/*":
            in_comment = True
            i += 1
        elif line[i] == "'":
            in_string = True
        i += 1
    return in_comment, in_string


def split_batches(script: str) -> list[Batch]:
    """Split on lines containing only ``GO`` (outside block comments)."""
    batches: list[Batch] = []
    current: list[str] = []
    start_line = 1
    in_comment = False
    in_string = False
    for number, line in enumerate(script.splitlines(), start=1):
        stripped = line.strip()
        at_top = not in_comment and not in_string
        if at_top and re.fullmatch(r"GO(\s+\d+)?\s*(--.*)?", stripped, re.IGNORECASE):
            if "".join(current).strip():
                batches.append(Batch("\n".join(current), start_line))
            current = []
            start_line = number + 1
            continue
        if not current:
            start_line = number
        current.append(line)
        in_comment, in_string = _scan_line_state(line, in_comment, in_string)
    if "".join(current).strip():
        batches.append(Batch("\n".join(current), start_line))
    return batches


def parse_header(tokens: Sequence[Token]) -> Header:
    """Find ``CREATE [OR ALTER] VIEW|PROC[EDURE]|FUNCTION name ... AS`` and the body start."""
    n = len(tokens)
    i = 0
    while i < n and not (is_keyword(tokens[i], "CREATE") or is_keyword(tokens[i], "ALTER")):
        i += 1
    if i >= n:
        raise SplitError("no CREATE/ALTER found")
    i += 1
    if i + 1 < n and is_keyword(tokens[i], "OR") and is_keyword(tokens[i + 1], "ALTER"):
        i += 2
    if i >= n:
        raise SplitError("incomplete header")
    word = upper(tokens[i])
    kind = {
        "PROC": "PROCEDURE",
        "PROCEDURE": "PROCEDURE",
        "VIEW": "VIEW",
        "FUNCTION": "FUNCTION",
        "TRIGGER": "TRIGGER",
    }
    if word not in kind:
        raise SplitError(f"unsupported module kind {word}")
    object_kind = kind[word]
    name, i = read_name(tokens, i + 1)
    if not name:
        raise SplitError("module name missing")
    depth = 0
    encrypted = False
    returns_table = False
    returns_table_var = False
    body_start: int | None = None
    while i < n:
        tok = tokens[i]
        if tok.token_type is TokenType.L_PAREN:
            depth += 1
        elif tok.token_type is TokenType.R_PAREN:
            depth -= 1
        elif depth == 0:
            up = upper(tok)
            if up == "ENCRYPTION" and tok.token_type is not TokenType.IDENTIFIER:
                encrypted = True
            elif up == "RETURNS" and i + 1 < n:
                nxt = tokens[i + 1]
                if upper(nxt) == "TABLE" and nxt.token_type is not TokenType.IDENTIFIER:
                    returns_table = True
                elif nxt.token_type is TokenType.PARAMETER:
                    returns_table_var = True
            elif up == "AS" and tok.token_type is not TokenType.IDENTIFIER:
                if not (i > 0 and upper(tokens[i - 1]) in {"EXEC", "EXECUTE"}):
                    body_start = i + 1
                    break
            elif up == "RETURN" and returns_table and tok.token_type is not TokenType.IDENTIFIER:
                body_start = i  # RETURNS TABLE RETURN (...) without AS
                break
        i += 1
    if body_start is None:
        raise SplitError("could not find AS in the module header")
    return Header(object_kind, name, body_start, encrypted, returns_table, returns_table_var)


def module_type_code(header: Header) -> str:
    """The ``sys.objects`` type code of a parsed module header."""
    if header.object_kind == "VIEW":
        return "V"
    if header.object_kind == "PROCEDURE":
        return "P"
    if header.returns_table:
        return "IF"
    if header.returns_table_var:
        return "TF"
    return "FN"


def extract_script_modules(script: str) -> list[ScriptModule]:
    """Turn the CREATE VIEW/PROC/FUNCTION batches of a script into module rows."""
    modules: list[ScriptModule] = []
    for batch in split_batches(script):
        try:
            tokens = tokenize(batch.text)
            header = parse_header(tokens)
        except SplitError:
            continue
        if header.object_kind == "TRIGGER":
            continue
        first = next(t for t in tokens if is_keyword(t, "CREATE") or is_keyword(t, "ALTER"))
        definition: str | None = batch.text[first.start :].rstrip()
        if header.encrypted:
            definition = None  # sys.sql_modules.definition is NULL for encrypted modules
        code = module_type_code(header)
        schema = header.name[-2] if len(header.name) >= 2 else "dbo"
        modules.append(ScriptModule(schema or "dbo", header.name[-1], code, definition))
    return modules


def _is_cte_start(tokens: Sequence[Token], i: int) -> bool:
    """``WITH name AS (`` / ``WITH name (cols) AS (`` as opposed to a table hint."""
    if i + 2 >= len(tokens):
        return False
    name_tok, after = tokens[i + 1], tokens[i + 2]
    if not is_name_token(name_tok):
        return False
    return upper(after) == "AS" or after.token_type is TokenType.L_PAREN


@dataclass(slots=True)
class _State:
    tokens: list[Token]
    kind: str = ""
    eff: str = ""  # effective DML kind (differs from kind for WITH ... INSERT)
    main_seen: bool = False
    set_seen: bool = False
    src_seen: bool = False  # INSERT ... SELECT/VALUES/EXEC seen


def split_statements(tokens: Sequence[Token], source: str) -> list[Stmt]:
    stmts: list[Stmt] = []
    st = _State(tokens=[])
    depth = 0
    case_depth = 0

    def flush() -> None:
        nonlocal st
        if st.tokens:
            first, last = st.tokens[0], st.tokens[-1]
            stmts.append(Stmt(st.kind, st.tokens, source[first.start : last.end + 1], first.line))
        st = _State(tokens=[])

    def begin(tok: Token, i: int) -> None:
        word = upper(tok)
        if tok.token_type is TokenType.COMMAND and word == "UPDATE STATISTICS":
            word = "UPDATE_STATISTICS"
        if tok.token_type is TokenType.IDENTIFIER:
            word = "IDENT"
        if word == "EXECUTE":
            word = "EXEC"
        if (
            word not in _STATEMENT_STARTS
            and i + 1 < len(tokens)
            and tokens[i + 1].token_type is TokenType.COLON
        ):
            word = "LABEL"
        st.kind = word
        st.eff = word

    for i, tok in enumerate(tokens):
        tt = tok.token_type
        up = upper(tok) if tt is not TokenType.IDENTIFIER and tt not in _STRING_TYPES else ""
        if tt is TokenType.COMMAND and up == "UPDATE STATISTICS":
            up = "UPDATE_STATISTICS"  # the tokenizer folds both words into one COMMAND token
        prev = tokens[i - 1] if i > 0 else None
        prev_up = upper(prev) if prev is not None else ""

        if tt is TokenType.SEMICOLON and depth == 0:
            flush()
            continue
        if tt is TokenType.L_PAREN:
            depth += 1
        elif tt is TokenType.R_PAREN:
            depth = max(0, depth - 1)
        if up == "CASE":
            case_depth += 1
        elif up == "END" and case_depth > 0:
            case_depth -= 1
            st.tokens.append(tok)
            continue

        is_start = (
            depth == 0
            and not (up == "ELSE" and case_depth > 0)
            and up in _STATEMENT_STARTS
            and not (prev is not None and prev.token_type in _NOT_KEYWORD_AFTER)
            and tt is not TokenType.L_PAREN
            and not (up == "UPDATE" and _opens_paren(tokens, i + 1))  # IF UPDATE(col)
        )
        if is_start and st.tokens:
            starts_new = _starts_new(up, st, prev_up, tokens, i)
            if starts_new:
                flush()
        if not st.tokens:
            begin(tok, i)
        else:
            _observe(st, up, depth)
        st.tokens.append(tok)
    flush()
    return stmts


def _opens_paren(tokens: Sequence[Token], i: int) -> bool:
    return i < len(tokens) and tokens[i].token_type is TokenType.L_PAREN


def _starts_new(up: str, st: _State, prev_up: str, tokens: Sequence[Token], i: int) -> bool:
    if up in _PLAIN_NEW:
        return True
    if up in {"SELECT", "INSERT", "UPDATE", "DELETE", "MERGE"}:
        if st.kind == "WITH" and not st.main_seen:
            return False
        if st.eff == "MERGE":
            return False
        if prev_up in {"FOR", "ON"}:
            return False
        if up == "SELECT":
            if prev_up in {"UNION", "ALL", "EXCEPT", "INTERSECT"}:
                return False
            if st.eff == "INSERT" and not st.src_seen:
                return False
            if st.kind in {"CREATE", "ALTER"} and prev_up == "AS":
                return False
        return True
    if up == "SET":
        # every WHEN ... UPDATE SET inside a MERGE belongs to the MERGE
        return not (st.eff == "MERGE" or (st.eff == "UPDATE" and not st.set_seen))
    if up in {"EXEC", "EXECUTE"}:
        if st.eff == "INSERT" and not st.src_seen:
            return False
        return prev_up not in {"GRANT", "DENY", "REVOKE", "AS"}
    if up == "IF":
        return st.kind not in {"DROP", "CREATE", "ALTER"}
    if up == "WITH":
        return _is_cte_start(tokens, i)
    if up == "FETCH":
        return prev_up not in {"ROW", "ROWS"}
    if up == "END":
        return True
    return True


def _observe(st: _State, up: str, depth: int) -> None:
    """Update per-statement flags for a token that continues the current statement."""
    if depth != 0:
        return
    is_main = up in {"SELECT", "INSERT", "UPDATE", "DELETE", "MERGE"}
    if is_main and st.kind == "WITH" and not st.main_seen:
        st.main_seen = True
        st.eff = up
    if up in {"SELECT", "VALUES", "EXEC", "EXECUTE", "DEFAULT"} and st.eff == "INSERT":
        st.src_seen = True
    if up == "SET" and st.eff in {"UPDATE", "MERGE"}:
        st.set_seen = True
