"""``scan-files``: build a lineage graph from the ``.sql`` files in a folder (no database).

Discovery turns the files into a :class:`CatalogData` (tables from ``CREATE TABLE``, modules from
``CREATE``/``ALTER VIEW|PROC|FUNCTION``, ``script`` rows for files that run DML) and hands it to
:func:`noesis_lineage.scan.build_graph`, so the parser and graph builder are shared with ``scan``.
Nothing here imports a database driver or network code.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

from sqlglot import exp
from sqlglot.tokenizer_core import Token

from noesis_lineage.catalog.snapshot import SnapshotCatalogSource
from noesis_lineage.catalog.source import (
    CatalogData,
    CatalogError,
    ColumnRow,
    ModuleRow,
    NodeNote,
    ObjectRow,
    PrimaryKeyRow,
    ScriptRow,
    ScriptStatement,
    TriggerRow,
)
from noesis_lineage.fswalk import MAX_FILE_BYTES, read_source_text, walk_files
from noesis_lineage.graph import GraphOptions, GraphResult
from noesis_lineage.parse.mysql_splitter import split_mysql_script
from noesis_lineage.parse.pg_splitter import parse_pg_module, split_pg_script, tokenize_pg
from noesis_lineage.parse.plsql_splitter import split_package_body, split_plsql_script
from noesis_lineage.parse.proc_splitter import (
    PROC_DIALECTS,
    parse_proc_header,
    split_script_blocks,
    tokenize_proc,
)
from noesis_lineage.parse.proc_splitter import _kw as proc_kw
from noesis_lineage.parse.resolve import DEFAULT_SCHEMAS, node_id
from noesis_lineage.parse.splitter import (
    DML_KINDS,
    SplitError,
    is_keyword,
    module_type_code,
    parse_header,
    read_name,
    split_batches,
    split_statements,
    tokenize,
    upper,
)
from noesis_lineage.parse.statements import (
    StatementParseError,
    parse_statement,
    sqlglot_dialect,
    table_parts,
)
from noesis_lineage.parse.triggers import (
    NotATableTrigger,
    TriggerHeader,
    parse_pg_trigger,
    parse_tsql_trigger,
)
from noesis_lineage.scan import build_graph
from noesis_lineage.validate import validate_graph

FILES_SCHEMA = "~files"
SUPPORTED_DIALECTS = ("tsql", "postgres", "mysql", "oracle", "snowflake", "ansi")
MAX_CATALOG_OBJECTS = 100_000
_MODULE_WORDS = {"VIEW": "V", "PROC": "P", "PROCEDURE": "P", "FUNCTION": "FN"}
_PG_TEMP = frozenset({"TEMP", "TEMPORARY"})
_PG_PREFIX = _PG_TEMP | {
    "OR",
    "REPLACE",
    "MATERIALIZED",
    "RECURSIVE",
    "GLOBAL",
    "LOCAL",
    "UNLOGGED",
    "CONSTRAINT",
}
_SCRIPT_WORTHY = DML_KINDS | {"EXEC", "CALL"}
_PROC_WORTHY = _SCRIPT_WORTHY | {"BEGIN", "DECLARE", "REPLACE", "EXECUTE"}
_PROC_CREATE_OBJECTS = frozenset(
    {"TABLE", "VIEW", "PROCEDURE", "FUNCTION", "PACKAGE", "TRIGGER", "TYPE", "SEQUENCE", "INDEX"}
)
_PROC_TEMP = frozenset({"TEMP", "TEMPORARY", "GLOBAL", "LOCAL", "VOLATILE"})
_PROC_CODES = {"VIEW": "V", "PROCEDURE": "P", "FUNCTION": "FN"}

Issue = tuple[str, str, int | None]


@dataclass(slots=True)
class _Def:
    schema: str
    name: str
    type_code: str
    file: str
    line: int
    definition: str | None = None
    columns: list[ColumnRow] = field(default_factory=list)
    primary_key: tuple[str, ...] = ()
    issues: list[Issue] = field(default_factory=list)
    trigger: TriggerRow | None = None


@dataclass(slots=True)
class _FileScan:
    defs: list[_Def] = field(default_factory=list)
    triggers: list[_Def] = field(default_factory=list)
    statements: list[ScriptStatement] = field(default_factory=list)
    worthy: bool = False
    issues: list[Issue] = field(default_factory=list)


@dataclass(slots=True)
class FilesScan:
    data: CatalogData
    warnings: list[str] = field(default_factory=list)


# -- CREATE TABLE ---------------------------------------------------------------------------
def _name_schema(parts: tuple[str, ...], default_schema: str) -> tuple[str, str]:
    schema = parts[-2] if len(parts) >= 2 else ""
    return schema or default_schema, parts[-1]


def _table_key(member: exp.Expr) -> list[str]:
    """Columns of a table-level ``PRIMARY KEY`` in key order; empty for any other member.

    T-SQL's ``PRIMARY KEY CLUSTERED (a, b)`` parses as a bare key constraint next to a
    clustered constraint that holds the columns."""
    items: list[Any] = []
    if (pk := member.find(exp.PrimaryKey)) is not None:
        items = pk.expressions
    elif member.find(exp.PrimaryKeyColumnConstraint) is not None:
        clustered = member.find(exp.ClusteredColumnConstraint, exp.NonClusteredColumnConstraint)
        if clustered is not None and isinstance(clustered.this, list):
            items = clustered.this
    names = [found.name for i in items if (found := i.find(exp.Column, exp.Identifier))]
    return names if len(names) == len(items) else []


def _column_rows(
    tree: exp.Expr, dialect: str
) -> tuple[tuple[str, ...], list[tuple[str, str, bool]], tuple[str, ...], bool]:
    """Table name parts, (name, type, nullable) per column, the primary key, and
    whether it is ``AS SELECT``."""
    target = tree.this if isinstance(tree, exp.Create) else None
    members: list[exp.Expr] = []
    if isinstance(target, exp.Schema):
        members = list(target.expressions)
        target = target.this
    parts = table_parts(target) if isinstance(target, exp.Table) else None
    if parts is None:
        raise StatementParseError("CREATE TABLE target is not a table name")
    primary_key: list[str] = []  # in key order
    for member in members:
        if not isinstance(member, exp.ColumnDef):
            primary_key += _table_key(member)
    key_columns = {name.lower() for name in primary_key}
    columns: list[tuple[str, str, bool]] = []
    for member in members:
        if not isinstance(member, exp.ColumnDef):
            continue
        kind = member.args.get("kind")
        nullable = member.name.lower() not in key_columns
        for constraint in member.args.get("constraints") or []:
            body = constraint.args.get("kind")
            if isinstance(body, exp.PrimaryKeyColumnConstraint) or (
                isinstance(body, exp.NotNullColumnConstraint) and not body.args.get("allow_null")
            ):
                nullable = False
            if isinstance(body, exp.PrimaryKeyColumnConstraint) and not key_columns:
                primary_key.append(member.name)
        columns.append(
            (
                member.name,
                kind.sql(dialect=sqlglot_dialect(dialect)) if kind is not None else "",
                nullable,
            )
        )
    return parts, columns, tuple(primary_key), tree.args.get("expression") is not None


def _table_def(
    text: str,
    tokens: list[Token],
    dialect: str,
    default_schema: str,
    file: str,
    line: int,
    *,
    temp: bool = False,
    name_at: int = 2,
) -> tuple[_Def | None, bool]:
    """The table a ``CREATE TABLE`` statement defines (None for temp tables and table
    variables) and whether the statement also reads other tables (``AS SELECT``)."""
    ctas = False
    try:
        parts, cols, key, ctas = _column_rows(parse_statement(text, dialect=dialect), dialect)
        issue: Issue | None = None
    except StatementParseError as exc:
        i = name_at
        while i + 2 < len(tokens) and upper(tokens[i]) in {"IF", "NOT", "EXISTS"}:
            i += 1
        parts, _ = read_name(tokens, i)
        cols, key = [], ()
        issue = ("parse_error", f"Could not read the column list ({exc})", line)
    if temp or not parts or parts[-1][:1] in {"#", "@"}:
        return None, ctas
    schema, name = _name_schema(parts, default_schema)
    table = _Def(schema, name, "U", file, line)
    table.columns = [ColumnRow(schema, name, c, t, n) for c, t, n in cols]
    table.primary_key = key
    if issue is not None:
        table.issues.append(issue)
    return table, ctas


# -- CREATE TRIGGER ---------------------------------------------------------------------------
def _trigger_def(
    header: TriggerHeader, default_schema: str, file: str, line: int, definition: str | None
) -> _Def:
    schema, table = _name_schema(header.table, default_schema)
    fn = _name_schema(header.function, default_schema) if header.function else None
    name = f"{table}.{header.name[-1]}" if fn is not None else header.name[-1]
    row = TriggerRow(
        schema=schema,
        name=name,
        parent_schema=schema,
        parent_name=table,
        timing=header.timing,
        events=header.events,
        definition=definition if fn is None else None,
        function_schema=fn[0] if fn is not None else None,
        function_name=fn[1] if fn is not None else None,
        old_table=header.old_table,
        new_table=header.new_table,
    )
    return _Def(schema, name, "TR", file, line, trigger=row)


def _trigger_issue(exc: SplitError, line: int) -> Issue:
    if isinstance(exc, NotATableTrigger):
        return ("unsupported_statement", "DDL and logon triggers are not analysed", line)
    return ("parse_error", f"Could not read the TRIGGER header ({exc})", line)


# -- per-dialect file discovery ---------------------------------------------------------------
def _discover_tsql(text: str, file: str, default_schema: str, out: _FileScan) -> None:
    for batch in split_batches(text):
        try:
            tokens = tokenize(batch.text)
        except SplitError as exc:
            out.issues.append(
                ("parse_error", f"Could not tokenise the batch ({exc})", batch.first_line)
            )
            continue
        if not tokens:
            continue
        first = tokens[0]
        if is_keyword(first, "CREATE") or is_keyword(first, "ALTER"):
            at = 1
            if upper(first) == "CREATE" and len(tokens) > 2 and upper(tokens[1]) == "OR":
                at = 3
            word = upper(tokens[at]) if at < len(tokens) else ""
            if word in _MODULE_WORDS:
                line = batch.first_line + first.line - 1
                try:
                    header = parse_header(tokens)
                except SplitError as exc:
                    out.issues.append(
                        ("parse_error", f"Could not read the {word} header ({exc})", line)
                    )
                    continue
                schema, name = _name_schema(header.name, default_schema)
                module = _Def(schema, name, module_type_code(header), file, line)
                module.definition = None if header.encrypted else batch.text[first.start :].rstrip()
                out.defs.append(module)
                continue
            if word == "TRIGGER":
                line = batch.first_line + first.line - 1
                try:
                    trigger = parse_tsql_trigger(tokens)
                except SplitError as exc:
                    out.issues.append(_trigger_issue(exc, line))
                    continue
                body = None if trigger.encrypted else batch.text[first.start :].rstrip()
                out.triggers.append(_trigger_def(trigger, default_schema, file, line, body))
                continue
        for stmt in split_statements(tokens, batch.text):
            line = batch.first_line + stmt.line - 1
            second = upper(stmt.tokens[1]) if len(stmt.tokens) > 1 else ""
            if stmt.kind == "CREATE" and second == "TABLE":
                table, _ = _table_def(stmt.text, stmt.tokens, "tsql", default_schema, file, line)
                if table is not None:
                    out.defs.append(table)
                continue
            if stmt.kind in {"CREATE", "ALTER"} and second == "TRIGGER":
                message = "A trigger must start its batch; put GO before it"
                out.issues.append(("unsupported_statement", message, line))
            out.statements.append(ScriptStatement(stmt.text, line))
            out.worthy = out.worthy or stmt.kind in _SCRIPT_WORTHY


def _discover_pg(text: str, file: str, default_schema: str, out: _FileScan) -> None:
    try:
        segments = split_pg_script(text)
    except SplitError as exc:
        out.issues.append(("parse_error", f"Could not tokenise the file ({exc})", 1))
        return
    for line, seg in segments:
        try:
            tokens = tokenize_pg(seg)
        except SplitError as exc:
            out.issues.append(("parse_error", f"Could not tokenise a statement ({exc})", line))
            continue
        if not tokens:
            continue
        words = [upper(t) for t in tokens[:8]]
        ctas = False
        if words[0] == "CREATE":
            i = 1
            temp = False
            while i < len(words) and words[i] in _PG_PREFIX:
                temp = temp or words[i] in _PG_TEMP
                i += 1
            word = words[i] if i < len(words) else ""
            if word in _MODULE_WORDS and not temp:
                try:
                    body = parse_pg_module(seg, "", "")
                except SplitError as exc:
                    out.issues.append(
                        ("parse_error", f"Could not read the {word} header ({exc})", line)
                    )
                    continue
                schema, name = _name_schema(body.header.name, default_schema)
                module = _Def(schema, name, _MODULE_WORDS[word], file, line, definition=seg)
                out.defs.append(module)
                continue
            if word == "TABLE":
                table, ctas = _table_def(
                    seg, tokens, "postgres", default_schema, file, line, temp=temp
                )
                if table is not None:
                    out.defs.append(table)
                if not ctas:
                    continue
                # CREATE TABLE ... AS SELECT also reads other tables: analyse it as a statement
            elif word == "TRIGGER":
                try:
                    trigger = parse_pg_trigger(tokens)
                except SplitError as exc:
                    out.issues.append(_trigger_issue(exc, line))
                    continue
                out.triggers.append(_trigger_def(trigger, default_schema, file, line, None))
                continue
        out.statements.append(ScriptStatement(seg, line))
        out.worthy = out.worthy or ctas or words[0] in _SCRIPT_WORTHY


def _split_proc_script(text: str, dialect: str) -> list[tuple[int, str]]:
    if dialect == "mysql":
        return split_mysql_script(text)
    if dialect == "oracle":
        return split_plsql_script(text)
    return split_script_blocks(text, dialect)


def _discover_proc(text: str, file: str, default_schema: str, out: _FileScan, dialect: str) -> None:
    """MySQL, Oracle, Snowflake and ANSI files: tables, views, routines and package bodies."""
    try:
        segments = _split_proc_script(text, dialect)
    except SplitError as exc:
        out.issues.append(("parse_error", f"Could not tokenise the file ({exc})", 1))
        return
    for line, seg in segments:
        try:
            tokens = tokenize_proc(seg, dialect)
        except SplitError as exc:
            out.issues.append(("parse_error", f"Could not tokenise a statement ({exc})", line))
            continue
        if not tokens:
            continue
        line = line + tokens[0].line - 1
        first = proc_kw(tokens[0])
        ctas = False
        if first == "CREATE":
            words = [proc_kw(t) for t in tokens[:16]]
            at = next((i for i, w in enumerate(words) if w in _PROC_CREATE_OBJECTS), None)
            obj = words[at] if at is not None else ""
            temp = any(w in _PROC_TEMP for w in words[: at or 0])
            if obj in _PROC_CODES and not temp and at is not None:
                try:
                    header = parse_proc_header(seg, dialect)
                except SplitError as exc:
                    out.issues.append(
                        ("parse_error", f"Could not read the {obj} header ({exc})", line)
                    )
                    continue
                schema, name = _name_schema(header.name, default_schema)
                out.defs.append(_Def(schema, name, _PROC_CODES[obj], file, line, definition=seg))
                continue
            if obj == "PACKAGE" and dialect == "oracle":
                if at is not None and words[at + 1 : at + 2] == ["BODY"]:
                    _discover_package(seg, file, default_schema, out, line)
                continue  # a package specification defines no analysable object
            if obj == "TABLE" and at is not None:
                table, ctas = _table_def(
                    seg,
                    tokens,
                    dialect,
                    default_schema,
                    file,
                    line,
                    temp=temp,
                    name_at=(at or 0) + 1,
                )
                if table is not None:
                    out.defs.append(table)
                if not ctas:
                    continue
            elif obj == "TRIGGER":
                out.issues.append(("unsupported_statement", "Triggers are not analysed", line))
                continue
        out.statements.append(ScriptStatement(seg, line))
        out.worthy = out.worthy or ctas or first in _PROC_WORTHY


def _discover_package(seg: str, file: str, default_schema: str, out: _FileScan, line: int) -> None:
    try:
        pkg, subs = split_package_body(seg)
    except SplitError as exc:
        out.issues.append(("parse_error", f"Could not read the package body ({exc})", line))
        return
    schema, pkg_name = _name_schema(pkg, default_schema)
    merged: dict[str, _Def] = {}
    for sub in subs:
        full = f"{pkg_name}.{sub.name}"
        text = sub.text
        earlier = merged.get(full.lower())
        if earlier is not None:
            earlier.definition = f"{earlier.definition}\n{text}"
            continue
        sub_line = line + sub.line - 1
        merged[full.lower()] = _Def(
            schema, full, sub.kind, file, sub_line, definition=f"CREATE OR REPLACE {text}"
        )
    out.defs.extend(merged.values())


# -- assembling the catalog -------------------------------------------------------------------
def _load_overlay(catalog: Path | None, dialect: str, warnings: list[str]) -> CatalogData:
    if catalog is None:
        return CatalogData(server_version="", database_name="")
    try:
        data = SnapshotCatalogSource([catalog]).read(
            schemas=[], row_counts=True, max_objects=MAX_CATALOG_OBJECTS
        )
    except OSError as exc:
        raise CatalogError(f"cannot read {catalog.name}: {exc.strerror or exc}") from None
    except ValueError:
        raise CatalogError(f"{catalog.name} is not valid JSON") from None
    if data.dialect is not None and data.dialect != dialect:
        warnings.append(
            f"the catalog snapshot is {data.dialect} but --dialect is {dialect}; "
            "parsing follows --dialect"
        )
    return data


def collect_files(
    root: Path,
    *,
    dialect: str,
    default_schema: str | None = None,
    catalog: Path | None = None,
) -> FilesScan:
    """Read every ``.sql`` file under ``root`` into a :class:`CatalogData`."""
    if dialect not in SUPPORTED_DIALECTS:
        raise CatalogError(f"scan-files supports --dialect {' or '.join(SUPPORTED_DIALECTS)}")
    if not root.is_dir():
        raise CatalogError(f"{root.name or root} is not a folder")
    warnings: list[str] = []
    schema_default = default_schema or DEFAULT_SCHEMAS[dialect]
    data = _load_overlay(catalog, dialect, warnings)
    walk = walk_files(root, (".sql",))
    warnings += walk.warnings

    defs: dict[tuple[str, str], _Def] = {}
    triggers: dict[tuple[str, str], _Def] = {}
    scripts: list[tuple[str, _FileScan]] = []
    for rel in walk.files:
        try:
            text, truncated = read_source_text(root / rel)
        except OSError as exc:
            warnings.append(f"cannot read {rel}: {exc.strerror or exc}")
            continue
        scan = _FileScan()
        if truncated:
            scan.issues.append(
                ("truncated", f"File is over {MAX_FILE_BYTES} bytes; only the start was read", None)
            )
        if dialect == "postgres":
            _discover_pg(text, rel, schema_default, scan)
        elif dialect in PROC_DIALECTS:
            _discover_proc(text, rel, schema_default, scan, dialect)
        else:
            _discover_tsql(text, rel, schema_default, scan)
        for d in [*scan.defs, *scan.triggers]:
            known = defs if d.trigger is None else triggers
            key = (d.schema.lower(), d.name.lower())
            earlier = known.get(key)
            if earlier is not None:
                d.issues = [
                    *earlier.issues,
                    (
                        "redefined",
                        f"Redefined at {d.file}:{d.line}; replaces the definition at "
                        f"{earlier.file}:{earlier.line}",
                        None,
                    ),
                ]
            if truncated:
                d.issues.append(scan.issues[0])
            known[key] = d
        own_issues = any(code != "truncated" for code, _, _ in scan.issues)
        if scan.worthy or own_issues or (truncated and not (scan.defs or scan.triggers)):
            scripts.append((rel, scan))

    overridden = set(defs)
    data.objects = [o for o in data.objects if (o.schema.lower(), o.name.lower()) not in overridden]
    data.columns = [
        c for c in data.columns if (c.schema.lower(), c.table.lower()) not in overridden
    ]
    data.primary_keys = [
        p for p in data.primary_keys if (p.schema.lower(), p.table.lower()) not in overridden
    ]
    data.modules = [m for m in data.modules if (m.schema.lower(), m.name.lower()) not in overridden]
    data.dependencies = [
        d
        for d in data.dependencies
        if (d.referencing_schema.lower(), d.referencing_name.lower()) not in overridden
    ]
    data.triggers = [t for t in data.triggers if (t.schema.lower(), t.name.lower()) not in triggers]
    for t in data.triggers:
        data.notes[(t.schema.lower(), t.name.lower())] = NodeNote(origin="catalog")
    for o in data.objects:
        data.notes[(o.schema.lower(), o.name.lower())] = NodeNote(origin="catalog")
    for key in sorted(defs):
        d = defs[key]
        data.objects.append(ObjectRow(d.schema, d.name, d.type_code))
        data.columns += d.columns
        if d.primary_key:
            data.primary_keys.append(PrimaryKeyRow(d.schema, d.name, d.primary_key))
        if d.type_code != "U":
            data.modules.append(ModuleRow(d.schema, d.name, d.definition))
        data.notes[key] = NodeNote(origin="ddl", file=d.file, line=d.line, issues=tuple(d.issues))

    for key in sorted(triggers):
        d = triggers[key]
        if d.trigger is not None:
            data.triggers.append(d.trigger)
        data.notes[key] = NodeNote(origin="ddl", file=d.file, line=d.line, issues=tuple(d.issues))

    seen_ids: set[str] = {node_id(o.schema, o.name) for o in data.objects}
    for rel, scan in scripts:
        name = rel.lower()
        sid = node_id(FILES_SCHEMA, name)
        if sid in seen_ids:
            warnings.append(f"{rel}: another file has the same lower-case path; skipped")
            continue
        seen_ids.add(sid)
        data.objects.append(ObjectRow(FILES_SCHEMA, name, "SCRIPT"))
        data.scripts.append(ScriptRow(FILES_SCHEMA, name, tuple(scan.statements)))
        data.notes[(FILES_SCHEMA, name)] = NodeNote(file=rel, line=1, issues=tuple(scan.issues))

    data.input_kind = "files"
    data.default_schema = schema_default
    data.database_name = data.database_name or "(files)"
    return FilesScan(data, warnings)


def scan_files(
    root: Path,
    *,
    dialect: str,
    default_schema: str | None = None,
    catalog: Path | None = None,
    include_sql: bool = False,
    now: datetime | None = None,
) -> GraphResult:
    scan = collect_files(root, dialect=dialect, default_schema=default_schema, catalog=catalog)
    result = build_graph(
        scan.data,
        dialect=dialect,
        options=GraphOptions(include_sql=include_sql, default_schema=scan.data.default_schema),
        now=now,
    )
    result.warnings[:0] = scan.warnings
    validate_graph(result.graph)
    return result
