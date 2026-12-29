"""Catalog columns by table, indexed so lookups stay O(1) however many tables there are."""

from __future__ import annotations

from collections.abc import Iterable, Iterator, Mapping, Sequence

ColumnKey = tuple[str, str]  # (schema, table), lower case


class KnownColumns(Mapping[ColumnKey, Sequence[str]]):
    def __init__(
        self, columns: Mapping[ColumnKey, Sequence[str]], default_schema: str | None = None
    ) -> None:
        self._columns = columns
        self._default = default_schema.lower() if default_schema else None
        self._by_table: dict[str, list[ColumnKey]] = {}
        for key in columns:
            self._by_table.setdefault(key[1], []).append(key)
        self._lower: dict[ColumnKey, frozenset[str]] = {}

    @classmethod
    def of(
        cls, columns: Mapping[ColumnKey, Sequence[str]] | None, default_schema: str | None = None
    ) -> KnownColumns:
        return columns if isinstance(columns, KnownColumns) else cls(columns or {}, default_schema)

    def __getitem__(self, key: ColumnKey) -> Sequence[str]:
        return self._columns[key]

    def __iter__(self) -> Iterator[ColumnKey]:
        return iter(self._columns)

    def __len__(self) -> int:
        return len(self._columns)

    def with_synonyms(self, targets: Iterable[tuple[ColumnKey, Sequence[str]]]) -> KnownColumns:
        """Adds each synonym (or partition) name with the columns of the table behind it."""
        extra: dict[ColumnKey, Sequence[str]] = {}
        for key, parts in targets:
            target = self.find(parts)
            if target is not None and key not in self._columns:
                extra[key] = self._columns[target]
        return KnownColumns({**self._columns, **extra}, self._default) if extra else self

    def set_default_schema(self, schema: str | None) -> None:
        self._default = schema.lower() if schema else None

    def find(self, parts: Sequence[str]) -> ColumnKey | None:
        """Table a name refers to: its own schema, else the default schema, else the only
        table with that name. None when that is ambiguous."""
        if not parts:
            return None
        name = parts[-1].lower()
        schema = parts[-2].lower() if len(parts) >= 2 and parts[-2] else self._default
        if schema is not None and (schema, name) in self._columns:
            return (schema, name)
        hits = self._by_table.get(name, ())
        return hits[0] if len(hits) == 1 else None

    def names(self, parts: Sequence[str]) -> list[str]:
        key = self.find(parts)
        return list(self._columns[key]) if key is not None else []

    def has_column(self, parts: Sequence[str], column: str) -> bool:
        key = self.find(parts)
        if key is None:
            return False
        lowered = self._lower.get(key)
        if lowered is None:
            lowered = self._lower[key] = frozenset(c.lower() for c in self._columns[key])
        return column.lower() in lowered
