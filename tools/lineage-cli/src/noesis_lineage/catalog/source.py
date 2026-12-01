"""Row shapes and the source protocol shared by the live reader and snapshots."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Protocol

# sys.objects.type codes we read. SN (synonym) rows resolve names but are never nodes.
OBJECT_TYPE_CODES: tuple[str, ...] = ("U", "V", "P", "FN", "IF", "TF", "SN")
MODULE_TYPE_CODES: tuple[str, ...] = ("V", "P", "FN", "IF", "TF")


class CatalogError(Exception):
    """A catalog could not be read or is malformed."""


class TooManyObjectsError(CatalogError):
    """The catalog holds more objects than --max-objects allows."""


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


@dataclass(slots=True)
class CatalogData:
    server_version: str
    database_name: str
    objects: list[ObjectRow] = field(default_factory=list)
    columns: list[ColumnRow] = field(default_factory=list)
    modules: list[ModuleRow] = field(default_factory=list)
    dependencies: list[DependencyRow] = field(default_factory=list)
    foreign_keys: list[ForeignKeyRow] = field(default_factory=list)
    synonyms: list[SynonymRow] = field(default_factory=list)
    row_counts: list[RowCountRow] = field(default_factory=list)


class CatalogSource(Protocol):
    def read(self, *, schemas: Sequence[str], row_counts: bool, max_objects: int) -> CatalogData:
        """Read the catalog.

        ``schemas`` limits modules and dependencies (the objects that get parsed); objects,
        columns, foreign keys and synonyms are always read for the whole database so that
        references can be resolved.
        """
        ...
