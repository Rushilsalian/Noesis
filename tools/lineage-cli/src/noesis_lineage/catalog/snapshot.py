"""Offline catalog snapshots (JSON) and the ``--dump-catalog`` writer.

``SnapshotCatalogSource`` merges one or more snapshot files and, optionally, T-SQL scripts whose
``CREATE`` views/procedures/functions become module rows (so ``legacy.sql`` stays the single
source of truth for its modules).
"""

from __future__ import annotations

import json
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from noesis_lineage.catalog.source import (
    CatalogData,
    CatalogError,
    ColumnRow,
    DependencyRow,
    ForeignKeyRow,
    ModuleRow,
    ObjectRow,
    PrimaryKeyRow,
    RowCountRow,
    SynonymRow,
    TriggerRow,
    check_object_limit,
)
from noesis_lineage.parse.splitter import extract_script_modules

SNAPSHOT_FORMAT = 1
READABLE_FORMATS = frozenset({1, 2, 3, 4})  # v2: `dialect`, v3: `triggers`, v4: `primaryKeys`
SNAPSHOT_FILE_NAME = "catalog.json"


_TRIGGER_OPTIONAL = {
    "language": "language",
    "functionSchema": "function_schema",
    "functionName": "function_name",
    "oldTable": "old_table",
    "newTable": "new_table",
}


def _trigger_dict(t: TriggerRow) -> dict[str, Any]:
    out: dict[str, Any] = {
        "schema": t.schema,
        "name": t.name,
        "parentSchema": t.parent_schema,
        "parentName": t.parent_name,
        "timing": t.timing,
        "events": list(t.events),
        "enabled": t.enabled,
        "definition": t.definition,
    }
    for key, attr in _TRIGGER_OPTIONAL.items():
        if (value := getattr(t, attr)) is not None:
            out[key] = value
    return out


def snapshot_to_dict(data: CatalogData) -> dict[str, Any]:
    versioned: dict[str, Any] = {"formatVersion": SNAPSHOT_FORMAT}
    if data.dialect is not None:  # v2 records the dialect (MySQL, Oracle and Snowflake scans)
        versioned = {"formatVersion": 2, "dialect": data.dialect}
    if data.triggers:
        versioned["formatVersion"] = 3
    if data.primary_keys or any(f.ref_columns for f in data.foreign_keys):
        versioned["formatVersion"] = 4
    return {
        **versioned,
        "serverVersion": data.server_version,
        "databaseName": data.database_name,
        "objects": [
            {"schema": o.schema, "name": o.name, "type": o.type_code} for o in data.objects
        ],
        "columns": [
            {
                "schema": c.schema,
                "table": c.table,
                "name": c.name,
                "dataType": c.data_type,
                "nullable": c.nullable,
            }
            for c in data.columns
        ],
        "modules": [
            {"schema": m.schema, "name": m.name, "definition": m.definition} for m in data.modules
        ],
        "dependencies": [
            {
                "referencingSchema": d.referencing_schema,
                "referencingName": d.referencing_name,
                "referencedServer": d.referenced_server,
                "referencedDatabase": d.referenced_database,
                "referencedSchema": d.referenced_schema,
                "referencedName": d.referenced_name,
            }
            for d in data.dependencies
        ],
        "foreignKeys": [
            {
                "name": f.name,
                "parentSchema": f.parent_schema,
                "parentTable": f.parent_table,
                "refSchema": f.ref_schema,
                "refTable": f.ref_table,
                "columns": list(f.columns),
                **({"refColumns": list(f.ref_columns)} if f.ref_columns else {}),
            }
            for f in data.foreign_keys
        ],
        "synonyms": [
            {"schema": s.schema, "name": s.name, "baseObjectName": s.base_object_name}
            for s in data.synonyms
        ],
        "rowCounts": [
            {"schema": r.schema, "name": r.name, "rows": r.rows} for r in data.row_counts
        ],
        **({"triggers": [_trigger_dict(t) for t in data.triggers]} if data.triggers else {}),
        **(
            {
                "primaryKeys": [
                    {"schema": p.schema, "table": p.table, "columns": list(p.columns)}
                    for p in data.primary_keys
                ]
            }
            if data.primary_keys
            else {}
        ),
    }


def write_snapshot(data: CatalogData, directory: Path) -> Path:
    """Write ``catalog.json`` into ``directory`` (local only; it contains module definitions)."""
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / SNAPSHOT_FILE_NAME
    text = json.dumps(snapshot_to_dict(data), indent=2, ensure_ascii=False)
    path.write_bytes((text + "\n").encode("utf-8"))
    return path


def _merge_dict(data: CatalogData, raw: dict[str, Any]) -> None:
    try:
        data.objects += [
            ObjectRow(o["schema"], o["name"], o["type"]) for o in raw.get("objects", [])
        ]
        data.columns += [
            ColumnRow(c["schema"], c["table"], c["name"], c["dataType"], bool(c["nullable"]))
            for c in raw.get("columns", [])
        ]
        data.modules += [
            ModuleRow(m["schema"], m["name"], m.get("definition")) for m in raw.get("modules", [])
        ]
        data.dependencies += [
            DependencyRow(
                d["referencingSchema"],
                d["referencingName"],
                d.get("referencedServer"),
                d.get("referencedDatabase"),
                d.get("referencedSchema"),
                d["referencedName"],
            )
            for d in raw.get("dependencies", [])
        ]
        data.foreign_keys += [
            ForeignKeyRow(
                f["name"],
                f["parentSchema"],
                f["parentTable"],
                f["refSchema"],
                f["refTable"],
                tuple(f["columns"]),
                tuple(f.get("refColumns", ())),
            )
            for f in raw.get("foreignKeys", [])
        ]
        data.primary_keys += [
            PrimaryKeyRow(p["schema"], p["table"], tuple(p["columns"]))
            for p in raw.get("primaryKeys", [])
        ]
        data.synonyms += [
            SynonymRow(s["schema"], s["name"], s["baseObjectName"]) for s in raw.get("synonyms", [])
        ]
        data.row_counts += [
            RowCountRow(r["schema"], r["name"], int(r["rows"])) for r in raw.get("rowCounts", [])
        ]
        data.triggers += [
            TriggerRow(
                schema=t["schema"],
                name=t["name"],
                parent_schema=t["parentSchema"],
                parent_name=t["parentName"],
                timing=t["timing"],
                events=tuple(t["events"]),
                enabled=bool(t["enabled"]),
                definition=t.get("definition"),
                **{attr: t.get(key) for key, attr in _TRIGGER_OPTIONAL.items()},
            )
            for t in raw.get("triggers", [])
        ]
    except KeyError as exc:
        raise CatalogError(f"Malformed snapshot: missing key {exc}") from None


class SnapshotCatalogSource:
    def __init__(self, snapshots: Sequence[Path], scripts: Sequence[Path] = ()) -> None:
        self._snapshots = list(snapshots)
        self._scripts = list(scripts)

    def read(self, *, schemas: Sequence[str], row_counts: bool, max_objects: int) -> CatalogData:
        data = CatalogData(server_version="", database_name="")
        for i, path in enumerate(self._snapshots):
            raw = json.loads(path.read_text(encoding="utf-8"))
            if raw.get("formatVersion", SNAPSHOT_FORMAT) not in READABLE_FORMATS:
                raise CatalogError(f"Unsupported snapshot format in {path.name}")
            if i == 0:
                data.dialect = raw.get("dialect")
                data.server_version = str(raw.get("serverVersion", ""))
                data.database_name = str(raw.get("databaseName", ""))
            _merge_dict(data, raw)
        for script in self._scripts:
            for mod in extract_script_modules(script.read_text(encoding="utf-8")):
                data.objects.append(ObjectRow(mod.schema, mod.name, mod.type_code))
                data.modules.append(ModuleRow(mod.schema, mod.name, mod.definition))
        check_object_limit(data.objects, schemas, max_objects, what="snapshot")
        wanted = {s.lower() for s in schemas}
        if wanted:
            data.modules = [m for m in data.modules if m.schema.lower() in wanted]
            data.dependencies = [
                d for d in data.dependencies if d.referencing_schema.lower() in wanted
            ]
        if not row_counts:
            data.row_counts = []
        return data
