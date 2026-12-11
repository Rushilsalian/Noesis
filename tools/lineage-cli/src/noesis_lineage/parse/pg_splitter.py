"""Token-level PostgreSQL & PL/pgSQL header parser and statement splitter."""

from __future__ import annotations

import re
from dataclasses import dataclass

from sqlglot.dialects.postgres import Postgres
from sqlglot.tokenizer_core import Token, TokenType

from noesis_lineage.parse.splitter import (
    Header,
    SplitError,
    Stmt,
    is_keyword,
    read_name,
    upper,
)

_PG_DML = frozenset({"SELECT", "INSERT", "UPDATE", "DELETE", "MERGE", "WITH"})
_DOLLAR_RE = re.compile(r"\$([A-Za-z_][\w]*)?\$")


@dataclass(frozen=True, slots=True)
class PgBody:
    header: Header
    language: str  # sql | plpgsql | external | other
    body_sql: str
    dynamic_sql_lines: tuple[int, ...] = ()


def tokenize_pg(sql: str) -> list[Token]:
    try:
        return list(Postgres.Tokenizer().tokenize(sql))
    except Exception as exc:
        raise SplitError(f"postgres tokenizer failed: {type(exc).__name__}") from None


def _extract_quoted_body(sql: str, after_pos: int) -> str | None:
    """Extract dollar-quoted ``$tag$...$tag$`` or single-quoted ``'...'`` body after ``AS``."""
    rest = sql[after_pos:]
    stripped = rest.lstrip()
    if not stripped:
        return None
    m = _DOLLAR_RE.match(stripped)
    if m:
        delim = m.group(0)
        start = len(delim)
        end = stripped.find(delim, start)
        if end != -1:
            return stripped[start:end]
    if stripped.startswith("'"):
        i = 1
        out: list[str] = []
        n = len(stripped)
        while i < n:
            if stripped[i] == "'":
                if i + 1 < n and stripped[i + 1] == "'":
                    out.append("'")
                    i += 2
                    continue
                return "".join(out)
            out.append(stripped[i])
            i += 1
    return None


def parse_pg_module(definition: str, schema: str, name: str) -> PgBody:
    """Parse a PostgreSQL view, materialized view, function, or procedure definition."""
    stripped = definition.lstrip()
    tokens = tokenize_pg(definition)
    if not tokens:
        raise SplitError("empty postgres module definition")

    # Case 1: bare SELECT / WITH (e.g. direct output of pg_get_viewdef)
    first_up = upper(tokens[0])
    if first_up in {"SELECT", "WITH", "VALUES"} or stripped.startswith("("):
        return PgBody(
            header=Header(
                object_kind="VIEW",
                name=(schema, name),
                body_start=0,
                encrypted=False,
                returns_table=True,
                returns_table_var=False,
            ),
            language="sql",
            body_sql=definition,
        )

    n = len(tokens)
    i = 0
    while i < n and not (is_keyword(tokens[i], "CREATE") or is_keyword(tokens[i], "ALTER")):
        i += 1
    if i >= n:
        raise SplitError("no CREATE/ALTER found in postgres definition")
    i += 1
    if i + 1 < n and is_keyword(tokens[i], "OR") and is_keyword(tokens[i + 1], "REPLACE"):
        i += 2
    if i < n and is_keyword(tokens[i], "MATERIALIZED"):
        i += 1
    if i >= n:
        raise SplitError("incomplete postgres module header")

    word = upper(tokens[i])
    kind_map = {"VIEW": "VIEW", "FUNCTION": "FUNCTION", "PROCEDURE": "PROCEDURE"}
    if word not in kind_map:
        raise SplitError(f"unsupported postgres module kind {word}")
    object_kind = kind_map[word]

    parsed_name, i = read_name(tokens, i + 1)
    if not parsed_name:
        parsed_name = (schema, name)

    depth = 0
    returns_table = object_kind == "VIEW"
    language = "sql" if object_kind == "VIEW" else "plpgsql"
    as_idx: int | None = None
    begin_atomic_idx: int | None = None

    while i < n:
        tok = tokens[i]
        if tok.token_type is TokenType.L_PAREN:
            depth += 1
        elif tok.token_type is TokenType.R_PAREN:
            depth = max(0, depth - 1)
        elif depth == 0:
            up = upper(tok)
            if up == "RETURNS" and i + 1 < n:
                nxt_up = upper(tokens[i + 1])
                if nxt_up in {"TABLE", "SETOF"}:
                    returns_table = True
            elif up == "LANGUAGE" and i + 1 < n:
                language = upper(tokens[i + 1]).lower()
            elif up == "AS" and tok.token_type is not TokenType.IDENTIFIER and as_idx is None:
                # Could be `AS $fn$ ... $fn$` OR `AS $$ ... $$` OR `VIEW AS SELECT ...`
                as_idx = i
                if object_kind == "VIEW":
                    break
                # Look ahead for LANGUAGE after AS '...'
            elif (
                up == "BEGIN" and i + 1 < n and upper(tokens[i + 1]) == "ATOMIC" and as_idx is None
            ):
                begin_atomic_idx = i
                language = "sql"
                break
        i += 1

    if object_kind == "VIEW":
        if as_idx is None:
            raise SplitError("could not find AS in postgres view header")
        body_sql = definition[tokens[as_idx].end + 1 :].strip()
        return PgBody(
            header=Header(
                object_kind="VIEW",
                name=parsed_name,
                body_start=0,
                encrypted=False,
                returns_table=True,
                returns_table_var=False,
            ),
            language="sql",
            body_sql=body_sql,
        )

    if begin_atomic_idx is not None:
        raw_body = definition[tokens[begin_atomic_idx + 1].end + 1 :].strip()
        if raw_body.upper().endswith("END"):
            raw_body = raw_body[:-3].strip()
        return PgBody(
            header=Header(
                object_kind=object_kind,
                name=parsed_name,
                body_start=0,
                encrypted=False,
                returns_table=returns_table,
                returns_table_var=False,
            ),
            language=language,
            body_sql=raw_body,
        )

    if as_idx is None:
        raise SplitError("could not find AS in postgres function header")

    quoted = _extract_quoted_body(definition, tokens[as_idx].end + 1)
    if quoted is None:
        raise SplitError("could not locate dollar-quoted or string body in postgres routine")

    return PgBody(
        header=Header(
            object_kind=object_kind,
            name=parsed_name,
            body_start=0,
            encrypted=False,
            returns_table=returns_table,
            returns_table_var=False,
        ),
        language=language,
        body_sql=quoted,
    )


def _split_top_level_semicolons(body: str) -> list[tuple[int, str]]:
    """Split SQL/PLpgSQL text on top-level semicolons outside strings/comments/parens."""
    tokens = tokenize_pg(body)
    segments: list[tuple[int, str]] = []
    cur: list[Token] = []
    depth = 0

    for tok in tokens:
        if tok.token_type is TokenType.L_PAREN:
            depth += 1
        elif tok.token_type is TokenType.R_PAREN:
            depth = max(0, depth - 1)
        if tok.token_type is TokenType.SEMICOLON and depth == 0:
            if cur:
                segments.append((cur[0].line, body[cur[0].start : cur[-1].end + 1]))
                cur = []
            continue
        cur.append(tok)
    if cur:
        segments.append((cur[0].line, body[cur[0].start : cur[-1].end + 1]))
    return segments


def _unwrap_plpgsql_segment(text: str, line: int) -> tuple[list[Stmt], bool]:
    """Convert one PL/pgSQL statement segment into executable SQL ``Stmt``s + dynamic_sql flag."""
    tokens = tokenize_pg(text)
    if not tokens:
        return [], False

    # Strip leading DECLARE ... BEGIN or standalone BEGIN / EXCEPTION labels
    i = 0
    n = len(tokens)
    while i < n and upper(tokens[i]) in {"BEGIN", "THEN", "LOOP", "ELSE"}:
        i += 1
    if i >= n:
        return [], False

    # Skip DECLARE block preamble before BEGIN if merged into one segment
    if upper(tokens[i]) == "DECLARE":
        begin_pos = next((j for j in range(i + 1, n) if upper(tokens[j]) == "BEGIN"), None)
        if begin_pos is None:
            decl = tokens[i + 1 :]
            if any(t.token_type is TokenType.COLON_EQ for t in decl):
                return [Stmt("ASSIGN", decl, text[decl[0].start :].strip(), line)], False
            return [], False
        i = begin_pos + 1
        while i < n and upper(tokens[i]) in {"BEGIN", "THEN", "LOOP"}:
            i += 1
        if i >= n:
            return [], False

    up = upper(tokens[i])

    # Standalone END / RAISE / EXIT / CONTINUE / CLOSE
    if up in {"END", "RAISE", "EXIT", "CONTINUE", "CLOSE", "COMMIT", "ROLLBACK", "EXCEPTION"}:
        return [], False

    # Dynamic SQL: EXECUTE '...' or RETURN QUERY EXECUTE '...'
    if up == "EXECUTE" and not (i + 1 < n and upper(tokens[i + 1]) == "FUNCTION"):
        return [], True

    if up == "RETURN":
        if i + 2 < n and upper(tokens[i + 1]) == "QUERY":
            if upper(tokens[i + 2]) == "EXECUTE":
                return [], True
            rest = text[tokens[i + 2].start :].strip()
            rest_toks = tokenize_pg(rest)
            if rest_toks:
                return [Stmt(upper(rest_toks[0]), rest_toks, rest, line)], False
            return [], False
        # Scalar RETURN <expr>: parse SELECT <expr> when containing calls/subqueries
        rest = text[tokens[i + 1].start :].strip() if i + 1 < n else ""
        if rest and "(" in rest:
            sel = f"SELECT {rest}"
            sel_toks = tokenize_pg(sel)
            return [Stmt("SELECT", sel_toks, sel, line)], False
        return [], False

    if up == "PERFORM":
        rest = text[tokens[i + 1].start :].strip() if i + 1 < n else ""
        if rest:
            sel = f"SELECT {rest}"
            sel_toks = tokenize_pg(sel)
            return [
                Stmt("PERFORM", tokens[i + 1 :], rest, line),
                Stmt("SELECT", sel_toks, sel, line),
            ], False
        return [], False

    if up == "CALL" and i + 1 < n:
        rest = text[tokens[i].end + 1 :].strip()
        return [Stmt("CALL", tokenize_pg(rest), rest, line)], False

    # Assignment `v_var := (SELECT ...)` or `SELECT ... INTO v_var`
    if i + 1 < n and tokens[i + 1].token_type is TokenType.COLON_EQ:
        assign = Stmt("ASSIGN", tokens[i:], text[tokens[i].start :].strip(), line)
        expr_start = tokens[i + 2].start if i + 2 < n else None
        if expr_start is not None:
            rhs = text[expr_start:].strip()
            if "(" in rhs:
                sel = f"SELECT {rhs}"
                sel_toks = tokenize_pg(sel)
                return [assign, Stmt("SELECT", sel_toks, sel, line)], False
        return [assign], False

    # IF cond THEN stmt ... strip header up to THEN
    if up in {"IF", "ELSIF"}:
        then_idx = next((j for j in range(i + 1, n) if upper(tokens[j]) == "THEN"), None)
        out: list[Stmt] = []
        if then_idx is not None:
            cond = text[tokens[i + 1].start : tokens[then_idx].start].strip()
            if "(" in cond and "SELECT" in cond.upper():
                sel = f"SELECT CASE WHEN {cond} THEN 1 ELSE 0 END"
                sel_toks = tokenize_pg(sel)
                out.append(Stmt("SELECT", sel_toks, sel, line))
            if then_idx + 1 < n:
                tail = text[tokens[then_idx + 1].start :].strip()
                sub_stmts, dyn = _unwrap_plpgsql_segment(tail, tokens[then_idx + 1].line)
                out.extend(sub_stmts)
                return out, dyn
        return out, False

    # FOR rec IN SELECT ... LOOP stmt
    if up == "FOR":
        in_idx = next((j for j in range(i + 1, n) if upper(tokens[j]) == "IN"), None)
        loop_idx = next((j for j in range(i + 1, n) if upper(tokens[j]) == "LOOP"), None)
        out = []
        if in_idx is not None and loop_idx is not None and in_idx < loop_idx:
            q = text[tokens[in_idx + 1].start : tokens[loop_idx].start].strip()
            q_toks = tokenize_pg(q)
            if q_toks and upper(q_toks[0]) in _PG_DML:
                out.append(Stmt(upper(q_toks[0]), q_toks, q, tokens[in_idx + 1].line))
        if loop_idx is not None and loop_idx + 1 < n:
            tail = text[tokens[loop_idx + 1].start :].strip()
            sub_stmts, dyn = _unwrap_plpgsql_segment(tail, tokens[loop_idx + 1].line)
            out.extend(sub_stmts)
            return out, dyn
        return out, False

    if up in _PG_DML:
        slice_text = text[tokens[i].start :].strip()
        slice_toks = tokenize_pg(slice_text)
        return [Stmt(up, slice_toks, slice_text, line)], False

    if up == "CREATE":
        slice_text = text[tokens[i].start :].strip()
        # Handle CREATE [TEMP|TEMPORARY] TABLE x AS SELECT ...
        if re.match(
            r"^CREATE\s+(?:GLOBAL\s+|LOCAL\s+)?(?:TEMP|TEMPORARY\s+)?TABLE\b",
            slice_text,
            re.IGNORECASE,
        ):
            slice_toks = tokenize_pg(slice_text)
            return [Stmt("CREATE_TABLE_AS", slice_toks, slice_text, line)], False

    slice_toks = tokens[i:]
    slice_text = text[tokens[i].start :].strip()
    if any(t.token_type is TokenType.COLON_EQ for t in slice_toks):  # `v numeric := expr`
        return [Stmt("ASSIGN", slice_toks, slice_text, line)], False
    return [Stmt(up, slice_toks, slice_text, line)], False


def unwrap_pg_segment(text: str, line: int) -> tuple[list[Stmt], bool]:
    """Public entry for one top-level statement of a script (see ``_unwrap_plpgsql_segment``)."""
    return _unwrap_plpgsql_segment(text, line)


def split_pg_script(text: str) -> list[tuple[int, str]]:
    """Split a PostgreSQL script into ``(line, statement text)`` on top-level semicolons.

    Dollar-quoted bodies are single tokens, so their semicolons never split. A SQL-standard
    ``BEGIN ATOMIC ... END`` body keeps its inner semicolons."""
    tokens = tokenize_pg(text)
    segments: list[tuple[int, str]] = []
    cur: list[Token] = []
    depth = 0
    case_depth = 0
    atomic = False
    for i, tok in enumerate(tokens):
        up = upper(tok) if tok.token_type is not TokenType.IDENTIFIER else ""
        if tok.token_type is TokenType.L_PAREN:
            depth += 1
        elif tok.token_type is TokenType.R_PAREN:
            depth = max(0, depth - 1)
        elif depth == 0 and up == "CASE":
            case_depth += 1
        elif depth == 0 and up == "END":
            if case_depth > 0:
                case_depth -= 1
            elif atomic:
                atomic = False
        elif (
            depth == 0
            and up == "BEGIN"
            and i + 1 < len(tokens)
            and upper(tokens[i + 1]) == "ATOMIC"
        ):
            atomic = True
        if tok.token_type is TokenType.SEMICOLON and depth == 0 and not atomic:
            if cur:
                segments.append((cur[0].line, text[cur[0].start : cur[-1].end + 1]))
                cur = []
            continue
        cur.append(tok)
    if cur:
        segments.append((cur[0].line, text[cur[0].start : cur[-1].end + 1]))
    return segments


def split_pg_statements(pg_body: PgBody) -> tuple[list[Stmt], list[int]]:
    """Split a parsed Postgres module body into ``Stmt`` objects and dynamic-SQL lines."""
    stmts: list[Stmt] = []
    dynamic_lines: list[int] = []
    # Note: PL/pgSQL blocks frequently join `DECLARE ... BEGIN <stmt1>` into segment 0
    for line, seg in _split_top_level_semicolons(pg_body.body_sql):
        extracted, is_dyn = _unwrap_plpgsql_segment(seg, line)
        if is_dyn:
            dynamic_lines.append(line)
        stmts.extend(extracted)
    return stmts, dynamic_lines
