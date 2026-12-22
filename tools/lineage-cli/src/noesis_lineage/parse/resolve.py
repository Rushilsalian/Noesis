"""Name resolution: default schema ``dbo`` -> synonyms -> catalog; 3/4-part names -> external."""

from __future__ import annotations

import re
from collections.abc import Iterable, Sequence
from dataclasses import dataclass

from noesis_lineage.catalog.source import ObjectRow, SynonymRow

DEFAULT_DB = "(default)"  # database part of ``server..schema.name``
NODE_ID_RE = re.compile(r"^(\[([^\]]|\]\])+\]\.){1,3}\[([^\]]|\]\])+\]$")
SYSTEM_SCHEMAS = frozenset({"sys", "information_schema", "pg_catalog", "pg_toast"})
_TYPE_BY_CODE = {
    "U": "table",
    "V": "view",
    "P": "procedure",
    "FN": "function",
    "IF": "function",
    "TF": "function",
    "SCRIPT": "script",  # a .sql file with statements (scan-files); never a database object code
}
_ROUTINES = frozenset({"procedure", "function"})
MAX_SYNONYM_HOPS = 5
DEFAULT_SCHEMAS = {
    "tsql": "dbo",
    "postgres": "public",
    "mysql": "default",
    "oracle": "default",
    "snowflake": "public",
    "ansi": "public",
}


def is_valid_node_id(value: str) -> bool:
    return NODE_ID_RE.fullmatch(value) is not None


def node_id(*parts: str) -> str:
    """Lower-cased bracket-quoted parts joined by '.', ']' escaped as ']]'."""
    return ".".join("[" + p.lower().replace("]", "]]") + "]" for p in parts)


def split_object_name(text: str) -> tuple[str, ...]:
    """Split ``[a].[b]`` / ``a.b.c`` (as stored in sys.synonyms.base_object_name)."""
    parts: list[str] = []
    buf: list[str] = []
    i = 0
    in_bracket = False
    while i < len(text):
        ch = text[i]
        if in_bracket:
            if ch == "]":
                if i + 1 < len(text) and text[i + 1] == "]":
                    buf.append("]")
                    i += 1
                else:
                    in_bracket = False
            else:
                buf.append(ch)
        elif ch == "[":
            in_bracket = True
        elif ch == ".":
            parts.append("".join(buf))
            buf = []
        else:
            buf.append(ch)
        i += 1
    parts.append("".join(buf))
    return tuple(parts)


@dataclass(frozen=True, slots=True)
class NodeInfo:
    id: str
    type: str  # table | view | procedure | function | external
    schema: str
    name: str


class Resolver:
    def __init__(
        self,
        objects: Iterable[ObjectRow],
        synonyms: Iterable[SynonymRow],
        database_name: str,
        *,
        default_schema: str = "dbo",
        infer_tables: bool = False,
    ) -> None:
        self.infer_tables = infer_tables
        self.inferred: dict[str, int | None] = {}  # id -> line (relative) of the first reference
        self._db = database_name.lower()
        self._default_schema = default_schema
        self._global_default = default_schema
        self._local: dict[tuple[str, str], NodeInfo] = {}
        self._synonyms: dict[tuple[str, str], str] = {}
        self.collisions: list[str] = []  # ids shared by different objects; only one is kept
        for o in objects:
            if o.type_code in _TYPE_BY_CODE:
                key = (o.schema.lower(), o.name.lower())
                info = NodeInfo(
                    node_id(o.schema, o.name), _TYPE_BY_CODE[o.type_code], o.schema, o.name
                )
                known = self._local.get(key)
                if known is None:
                    self._local[key] = info
                    continue
                routine, relation = info.type in _ROUTINES, known.type not in _ROUTINES
                if routine and not relation:
                    continue  # overloads share one node
                # Ids are case-insensitive and have no object kind: one node per name. A table or
                # view wins over a routine, whatever order the catalog lists them in.
                if not routine and not relation:
                    self._local[key] = info
                self.collisions.append(info.id)
        for s in synonyms:
            self._synonyms[(s.schema.lower(), s.name.lower())] = s.base_object_name
        self.extra_nodes: dict[str, NodeInfo] = {}  # external and synthesised nodes
        # Oracle package procedures are named `pkg.proc`; `pkg.proc(...)` calls must find them
        self._dotted = any("." in info.name for info in self._local.values())

    def set_default_schema(self, schema: str | None) -> None:
        """Schema for unqualified names; None restores the scan-wide default."""
        self._default_schema = schema or self._global_default

    def local_nodes(self) -> list[NodeInfo]:
        return list(self._local.values())

    def lookup(self, schema: str, name: str) -> NodeInfo | None:
        return self._local.get((schema.lower(), name.lower()))

    def is_system(self, parts: Sequence[str]) -> bool:
        return len(parts) >= 2 and parts[-2].lower() in SYSTEM_SCHEMAS

    def resolve(
        self, parts: Sequence[str], *, infer: bool = False, _hops: int = 0
    ) -> NodeInfo | None:
        """Return the node a name refers to, or None when it is not in the catalog.

        With ``infer`` (and a resolver built with ``infer_tables``) a name that is nowhere
        defined becomes an inferred table node instead of None."""
        if not parts or _hops > MAX_SYNONYM_HOPS:
            return None
        if len(parts) > 4:
            return None
        if self._dotted and len(parts) in {2, 3} and self.lookup(parts[-2], parts[-1]) is None:
            pkg = (
                self.lookup(parts[0], f"{parts[1]}.{parts[2]}")
                if len(parts) == 3
                else self.lookup(self._default_schema, f"{parts[0]}.{parts[1]}")
            )
            if pkg is not None:
                return pkg
        if len(parts) == 4 or (len(parts) == 3 and parts[0].lower() != self._db):
            return self._external(parts)
        if len(parts) == 3:
            parts = parts[1:]
        schema, name = (
            (parts[-2] or self._default_schema, parts[-1])
            if len(parts) == 2
            else (self._default_schema, parts[0])
        )
        hit = self.lookup(schema, name)
        if hit is not None:
            return hit
        base = self._synonyms.get((schema.lower(), name.lower()))
        if base is not None:
            return self.resolve(split_object_name(base), _hops=_hops + 1)
        if infer and self.infer_tables:
            return self.synthesize_table(parts)
        return None

    def _external(self, parts: Sequence[str]) -> NodeInfo | None:
        """``[server].[db].[schema].[name]`` as written. Empty parts get fixed placeholders:
        an omitted schema is ``dbo`` and an omitted database is ``(default)``."""
        last_schema = len(parts) - 2
        clean = [
            p or (self._default_schema if i == last_schema else DEFAULT_DB)
            for i, p in enumerate(parts)
        ]
        nid = node_id(*clean)
        if not is_valid_node_id(nid):
            return None
        info = self.extra_nodes.get(nid)
        if info is None:
            info = NodeInfo(nid, "external", clean[-2], clean[-1])
            self.extra_nodes[nid] = info
        return info

    def synthesize_table(self, parts: Sequence[str]) -> NodeInfo | None:
        """A table created at run time (SELECT INTO / CREATE TABLE) that the catalog lacks."""
        if len(parts) == 3 and parts[0].lower() == self._db:
            parts = parts[1:]
        if len(parts) > 2:
            return None
        schema, name = (
            (parts[0] or self._default_schema, parts[1])
            if len(parts) == 2
            else (self._default_schema, parts[0])
        )
        nid = node_id(schema, name)
        if not is_valid_node_id(nid):
            return None
        info = self.extra_nodes.get(nid)
        if info is None:
            info = NodeInfo(nid, "table", schema, name)
            self.extra_nodes[nid] = info
            if self.infer_tables:
                self.inferred.setdefault(nid, None)
        return info
