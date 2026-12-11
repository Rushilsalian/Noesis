"""``scan-dbt``: build a lineage graph from a dbt project (no database, Jinja never executed).

With a ``manifest.json`` the models, seeds, snapshots and sources come from the manifest, the
``depends_on`` lists become ``reads`` edges and the compiled SQL goes through the same parser as
``scan``. Without one, the ``models/`` folder is scanned for ``ref()`` and ``source()`` calls and
every model is marked partial (``jinja_unrendered``).
"""

from __future__ import annotations

import json
import re
from collections import Counter
from datetime import datetime
from pathlib import Path, PurePosixPath
from typing import Any

from noesis_lineage.catalog.source import (
    CatalogData,
    CatalogError,
    ColumnRow,
    DependencyRow,
    ModuleRow,
    NodeNote,
    ObjectRow,
)
from noesis_lineage.fswalk import read_source_text, walk_files
from noesis_lineage.graph import GraphOptions, GraphResult
from noesis_lineage.parse.resolve import DEFAULT_SCHEMAS
from noesis_lineage.scan import build_graph
from noesis_lineage.validate import validate_graph

DBT_SCHEMA = "dbt"  # schema of models found without a manifest (their real schema is unknown)
ADAPTER_DIALECTS = {
    "postgres": "postgres",
    "redshift": "postgres",
    "sqlserver": "tsql",
    "fabric": "tsql",
    "synapse": "tsql",
    "mysql": "mysql",
    "mariadb": "mysql",
    "oracle": "oracle",
    "snowflake": "snowflake",
}
# table, incremental and snapshot (and any custom materialization) give a table node
_VIEW_MATERIALIZATIONS = frozenset({"view", "ephemeral"})  # a missing value is a view too
_JINJA_COMMENT = re.compile(r"\{#.*?#\}", re.DOTALL)
_REF = re.compile(r"""\bref\s*\(\s*(['"])(.+?)\1(?:\s*,\s*(['"])(.+?)\3)?""")
_SOURCE = re.compile(r"""\bsource\s*\(\s*(['"])(.+?)\1\s*,\s*(['"])(.+?)\3""")


def _dict(value: object) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def _text(value: object) -> str:
    return value if isinstance(value, str) else ""


def _rel_path(raw: object, project: Path) -> str | None:
    """A manifest path as a posix path relative to the project; never absolute."""
    text = _text(raw).replace("\\", "/").strip()
    if not text:
        return None
    path = PurePosixPath(text)
    if path.is_absolute() or re.match(r"^[A-Za-z]:", text):
        try:
            path = PurePosixPath(Path(text).relative_to(project).as_posix())
        except ValueError:
            return path.name[:1024] or None
    if ".." in path.parts:
        return path.name[:1024] or None
    return str(path)[:1024]


def _load_manifest(path: Path) -> dict[str, Any]:
    try:
        raw = json.loads(path.read_text(encoding="utf-8-sig"))
    except OSError as exc:
        raise CatalogError(f"cannot read {path.name}: {exc.strerror or exc}") from None
    except ValueError:
        raise CatalogError(f"{path.name} is not valid JSON") from None
    if not isinstance(raw, dict) or not isinstance(raw.get("nodes"), dict):
        raise CatalogError(f"{path.name} is not a dbt manifest (no `nodes` object)")
    return raw


def _manifest_data(
    manifest: dict[str, Any], project: Path, dialect: str | None, warnings: list[str]
) -> tuple[CatalogData, str]:
    adapter = _text(_dict(manifest.get("metadata")).get("adapter_type")).lower()
    chosen = dialect or ADAPTER_DIALECTS.get(adapter)
    if chosen is None:
        chosen = "postgres"
        warnings.append(
            f"dbt adapter '{adapter or 'unknown'}' has no parser yet; compiled SQL is read with "
            "the postgres grammar (use --dialect to choose)"
        )
    data = CatalogData(server_version="dbt", database_name="")
    # (schema, name) per unique_id, for depends_on
    relation: dict[str, tuple[str, str]] = {}
    taken: dict[tuple[str, str], str] = {}
    databases: Counter[str] = Counter()
    entries: list[tuple[str, dict[str, Any], str]] = []  # (unique_id, node, kind)

    nodes = _dict(manifest.get("nodes"))
    for uid in sorted(nodes):
        node = _dict(nodes[uid])
        kind = _text(node.get("resource_type"))
        if kind in {"model", "seed", "snapshot"} and _dict(node.get("config")).get("enabled", True):
            entries.append((uid, node, kind))
    sources = _dict(manifest.get("sources"))
    for uid in sorted(sources):
        node = _dict(sources[uid])
        if _dict(node.get("config")).get("enabled", True):
            entries.append((uid, node, "source"))

    for uid, node, kind in entries:
        schema = _text(node.get("schema"))
        if kind == "source":
            name = _text(node.get("identifier")) or _text(node.get("name"))
        else:
            name = _text(node.get("alias")) or _text(node.get("name"))
        if not schema or not name:
            warnings.append(f"{uid}: no schema or name in the manifest; skipped")
            continue
        key = (schema.lower(), name.lower())
        if key in taken:
            warnings.append(f"{uid}: same relation as {taken[key]}; skipped")
            continue
        taken[key] = uid
        relation[uid] = (schema, name)
        if _text(node.get("database")):
            databases[_text(node.get("database"))] += 1

    data.database_name = databases.most_common(1)[0][0] if databases else "(dbt)"
    for uid, node, kind in entries:
        if uid not in relation:
            continue
        schema, name = relation[uid]
        key = (schema.lower(), name.lower())
        file = _rel_path(node.get("original_file_path"), project)
        materialized = _text(_dict(node.get("config")).get("materialized"))
        is_view = kind == "model" and materialized in _VIEW_MATERIALIZATIONS | {""}
        data.objects.append(ObjectRow(schema, name, "V" if is_view else "U"))
        for col_name, col in _dict(node.get("columns")).items():
            data.columns.append(
                ColumnRow(
                    schema,
                    name,
                    _text(_dict(col).get("name")) or col_name,
                    _text(_dict(col).get("data_type")),
                    True,
                )
            )
        issues: tuple[tuple[str, str, int | None], ...] = ()
        status: str | None = None
        if kind in {"model", "snapshot"}:
            code = (_text(node.get("compiled_code")) or _text(node.get("compiled_sql"))).strip()
            if code:
                # The parser reads module definitions; wrap the SELECT so line numbers match.
                data.modules.append(ModuleRow(schema, name, f"CREATE VIEW m AS {code}"))
                if not is_view:
                    data.derived.add(key)
            else:
                issues = (
                    (
                        "definition_unavailable",
                        "No compiled SQL in the manifest (run `dbt compile`), so only the "
                        "depends_on edges are known",
                        None,
                    ),
                )
                status = "partial" if is_view else None
            for dep in _dict(node.get("depends_on")).get("nodes") or []:
                if isinstance(dep, str) and dep in relation:
                    dep_schema, dep_name = relation[dep]
                    data.dependency_reads.append(
                        DependencyRow(schema, name, None, None, dep_schema, dep_name)
                    )
        data.notes[key] = NodeNote(
            origin="dbt", file=file, line=1 if file else None, status=status, issues=issues
        )
    data.input_kind = "dbt"
    data.dialect = chosen
    return data, chosen


def _files_data(project: Path, warnings: list[str]) -> CatalogData:
    models = project / "models"
    if not models.is_dir():
        raise CatalogError(
            "no target/manifest.json and no models/ folder: nothing to scan "
            "(pass --manifest or run `dbt compile`)"
        )
    data = CatalogData(server_version="dbt", database_name="(dbt)", input_kind="dbt")
    walk = walk_files(models, (".sql",))
    warnings += walk.warnings
    defined: dict[str, str] = {}  # lower-case model name -> file
    texts: dict[str, str] = {}
    for rel in walk.files:
        name = PurePosixPath(rel).stem
        file = f"models/{rel}"
        if name.lower() in defined:
            warnings.append(
                f"{file}: model name '{name}' is already defined in {defined[name.lower()]}"
            )
            continue
        try:
            text, _ = read_source_text(models / rel)
        except OSError as exc:
            warnings.append(f"cannot read {file}: {exc.strerror or exc}")
            continue
        defined[name.lower()] = file
        texts[name] = _JINJA_COMMENT.sub("", text)
        data.objects.append(ObjectRow(DBT_SCHEMA, name, "V"))
    seeds = project / "seeds"
    if seeds.is_dir():
        for rel in walk_files(seeds, (".csv",)).files:
            name = PurePosixPath(rel).stem
            if name.lower() not in defined:
                defined[name.lower()] = f"seeds/{rel}"
                data.objects.append(ObjectRow(DBT_SCHEMA, name, "U"))
                data.notes[(DBT_SCHEMA, name.lower())] = NodeNote(
                    origin="dbt", file=f"seeds/{rel}", line=1
                )

    extra: dict[tuple[str, str], NodeNote] = {}
    for name in sorted(texts, key=str.lower):
        file = defined[name.lower()]
        text = texts[name]
        data.notes[(DBT_SCHEMA, name.lower())] = NodeNote(
            origin="dbt",
            file=file,
            line=1,
            status="partial",
            issues=(
                (
                    "jinja_unrendered",
                    "Jinja is not rendered without a manifest; dependencies come from the "
                    "ref() and source() calls in the text",
                    None,
                ),
            ),
        )
        for match in _REF.finditer(text):
            target = match.group(4) or match.group(2)
            line = text.count("\n", 0, match.start()) + 1
            if target.lower() not in defined:  # a ref() to a model that is not in the folder
                extra[(DBT_SCHEMA, target.lower())] = NodeNote(
                    origin="inferred", file=file, line=line
                )
                data.objects.append(ObjectRow(DBT_SCHEMA, target, "U"))
                defined[target.lower()] = file
            data.dependency_reads.append(
                DependencyRow(DBT_SCHEMA, name, None, None, DBT_SCHEMA, target)
            )
        for match in _SOURCE.finditer(text):
            src_schema, src_name = match.group(2), match.group(4)
            key = (src_schema.lower(), src_name.lower())
            if key not in extra:
                line = text.count("\n", 0, match.start()) + 1
                extra[key] = NodeNote(origin="dbt", file=file, line=line)
                data.objects.append(ObjectRow(src_schema, src_name, "U"))
            data.dependency_reads.append(
                DependencyRow(DBT_SCHEMA, name, None, None, src_schema, src_name)
            )
    data.notes.update(extra)
    return data


def scan_dbt(
    project: Path,
    *,
    manifest: Path | None = None,
    dialect: str | None = None,
    now: datetime | None = None,
) -> GraphResult:
    if not project.is_dir():
        raise CatalogError(f"{project.name or project} is not a folder")
    if dialect is not None and (dialect == "ansi" or dialect not in DEFAULT_SCHEMAS):
        raise CatalogError("scan-dbt supports --dialect tsql, postgres, mysql, oracle or snowflake")
    if manifest is None:
        default = project / "target" / "manifest.json"
        manifest = default if default.is_file() else None
    elif not manifest.is_file():
        raise CatalogError(f"manifest not found: {manifest.name}")
    warnings: list[str] = []
    if manifest is not None:
        data, chosen = _manifest_data(_load_manifest(manifest), project, dialect, warnings)
    else:
        data, chosen = _files_data(project, warnings), dialect or "postgres"
        warnings.append(
            "no manifest.json: models are marked partial (Jinja is never executed); run "
            "`dbt compile` for column lineage"
        )
    data.default_schema = DEFAULT_SCHEMAS.get(chosen, "dbo")
    result = build_graph(data, dialect=chosen, options=GraphOptions(), now=now)
    result.warnings[:0] = warnings
    validate_graph(result.graph)
    return result
