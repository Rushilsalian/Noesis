"""Row shapes and the source protocol shared by the live reader and snapshots."""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from typing import Protocol

# Reading every column of a large catalog in one statement can take more than a minute.
DEFAULT_TIMEOUT_SECONDS = 120
DEFAULT_MAX_OBJECTS = 200_000


class CatalogError(Exception):
    """A catalog could not be read or is malformed.

    ``code`` is a short machine-readable reason when one applies (``driver_missing``)."""

    def __init__(self, message: str = "", *, code: str | None = None) -> None:
        super().__init__(message)
        self.code = code


class DriverMissingError(CatalogError):
    """The optional database driver for a dialect is not installed (``scan`` exits 2)."""

    def __init__(self, message: str) -> None:
        super().__init__(message, code="driver_missing")


class TooManyObjectsError(CatalogError):
    """The catalog holds more objects than --max-objects allows."""


class GraphTooLargeError(CatalogError):
    """The finished graph is over a limit of the lineage.json format."""


@dataclass(frozen=True, slots=True)
class ObjectRow:
    schema: str
    name: str
    type_code: str


@dataclass(frozen=True, slots=True)
class ColumnRow:
    schema: str
    table: str
    name: str
    data_type: str
    nullable: bool


@dataclass(frozen=True, slots=True)
class ModuleRow:
    schema: str
    name: str
    definition: str | None  # None means sys.sql_modules.definition is NULL (encrypted)


@dataclass(frozen=True, slots=True)
class DependencyRow:
    referencing_schema: str
    referencing_name: str
    referenced_server: str | None
    referenced_database: str | None
    referenced_schema: str | None
    referenced_name: str


@dataclass(frozen=True, slots=True)
class ForeignKeyRow:
    name: str
    parent_schema: str
    parent_table: str
    ref_schema: str
    ref_table: str
    columns: tuple[str, ...]  # child (parent-side) column names
    ref_columns: tuple[str, ...] = ()  # referenced columns, same order; empty when not read


@dataclass(frozen=True, slots=True)
class PrimaryKeyRow:
    schema: str
    table: str
    columns: tuple[str, ...]  # in key order


def foreign_key_rows(rows: Iterable[Sequence[str]]) -> list[ForeignKeyRow]:
    """Group ``(name, schema, table, ref schema, ref table, column, ref column)`` rows, which come
    in key order. The referenced columns are kept only when every one of them is known."""
    keys: dict[tuple[str, str, str, str, str], list[tuple[str, str]]] = {}
    for name, schema, table, ref_schema, ref_table, column, ref_column in rows:
        key = (name, schema, table, ref_schema, ref_table)
        keys.setdefault(key, []).append((column, ref_column))
    return [
        ForeignKeyRow(
            *key,
            tuple(c for c, _ in pairs),
            tuple(r for _, r in pairs) if all(r for _, r in pairs) else (),
        )
        for key, pairs in keys.items()
    ]


def primary_key_rows(rows: Iterable[Sequence[str]]) -> list[PrimaryKeyRow]:
    """Group ``(schema, table, column)`` rows, which come in key order."""
    keys: dict[tuple[str, str], list[str]] = {}
    for schema, table, column in rows:
        keys.setdefault((schema, table), []).append(column)
    return [PrimaryKeyRow(*key, tuple(columns)) for key, columns in keys.items()]


PRIMARY_KEYS_UNREAD = "primary keys could not be read; the ER diagram will not mark them"


@dataclass(frozen=True, slots=True)
class SynonymRow:
    schema: str
    name: str
    base_object_name: str


@dataclass(frozen=True, slots=True)
class RowCountRow:
    schema: str
    name: str
    rows: int


@dataclass(frozen=True, slots=True)
class TriggerRow:
    """A DML trigger. ``name`` is the node name: ``trigger`` (SQL Server, where names are unique per
    schema) or ``table.trigger`` (PostgreSQL, where they are unique per table only)."""

    schema: str
    name: str
    parent_schema: str
    parent_name: str
    timing: str  # before | after | instead_of
    events: tuple[str, ...]  # insert | update | delete | truncate
    enabled: bool = True
    definition: str | None = None  # SQL Server body; None means encrypted
    language: str | None = None  # set when the body is not SQL text, for example ``clr`` or ``c``
    function_schema: str | None = None  # PostgreSQL
    function_name: str | None = None
    old_table: str | None = None  # PostgreSQL transition table names
    new_table: str | None = None


@dataclass(frozen=True, slots=True)
class ScriptStatement:
    text: str
    line: int  # 1-based line of the statement in its file


@dataclass(frozen=True, slots=True)
class ScriptRow:
    """A ``.sql`` file with DML but no module definition; becomes a ``script`` node."""

    schema: str
    name: str
    statements: tuple[ScriptStatement, ...]


@dataclass(frozen=True, slots=True)
class NodeNote:
    """Extras for one object that a database catalog cannot provide (files, dbt)."""

    origin: str | None = None  # catalog | ddl | inferred | dbt
    file: str | None = None  # posix path relative to the scanned folder, never absolute
    line: int | None = None
    status: str | None = None  # parse status for a module that is not parsed at all
    issues: tuple[tuple[str, str, int | None], ...] = ()  # (code, message, line)


@dataclass(slots=True)
class CatalogData:
    server_version: str
    database_name: str
    objects: list[ObjectRow] = field(default_factory=list)
    columns: list[ColumnRow] = field(default_factory=list)
    modules: list[ModuleRow] = field(default_factory=list)
    dependencies: list[DependencyRow] = field(default_factory=list)
    foreign_keys: list[ForeignKeyRow] = field(default_factory=list)
    primary_keys: list[PrimaryKeyRow] = field(default_factory=list)
    synonyms: list[SynonymRow] = field(default_factory=list)
    row_counts: list[RowCountRow] = field(default_factory=list)
    triggers: list[TriggerRow] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)  # parts of the catalog that were not read
    # -- file and dbt inputs (all empty for a database scan) --------------------------------
    input_kind: str | None = None  # 'files' | 'dbt'; None for a live or snapshot catalog scan
    dialect: str | None = None  # dialect recorded in a v2 snapshot
    default_schema: str | None = None
    scripts: list[ScriptRow] = field(default_factory=list)
    notes: dict[tuple[str, str], NodeNote] = field(default_factory=dict)  # (schema, name) lower
    derived: set[tuple[str, str]] = field(default_factory=set)  # tables whose module row is parsed
    dependency_reads: list[DependencyRow] = field(default_factory=list)  # referenced -> referencing


def check_object_limit(
    objects: Sequence[ObjectRow], schemas: Sequence[str], max_objects: int, *, what: str
) -> None:
    """Abort above ``max_objects``. With a schema filter only the selected schemas count,
    because objects outside them reach the graph only when something selected uses them."""
    wanted = {s.lower() for s in schemas}
    count = sum(1 for o in objects if o.schema.lower() in wanted) if wanted else len(objects)
    if count <= max_objects:
        return
    where = "The selected schemas have" if wanted else f"The {what} has"
    raise TooManyObjectsError(
        f"{where} {count} objects, more than --max-objects ({max_objects}). "
        "Narrow the scan with --schema or raise the limit."
    )


class CatalogSource(Protocol):
    def read(self, *, schemas: Sequence[str], row_counts: bool, max_objects: int) -> CatalogData:
        """Read the catalog.

        ``schemas`` limits modules and dependencies (the objects that get parsed); objects,
        columns, foreign keys and synonyms are always read for the whole database so that
        references can be resolved.
        """
        ...
