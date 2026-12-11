"""Scan orchestration: read a catalog, build the graph, validate it."""

from __future__ import annotations

import json
from dataclasses import dataclass, replace
from datetime import datetime
from pathlib import Path

from noesis_lineage.catalog.snapshot import write_snapshot
from noesis_lineage.catalog.source import CatalogData, CatalogSource
from noesis_lineage.graph import GraphOptions, GraphResult
from noesis_lineage.graph import build_graph as _build_graph
from noesis_lineage.validate import validate_graph


@dataclass(frozen=True, slots=True)
class ScanSettings:
    graph: GraphOptions
    max_objects: int = 50_000
    dump_catalog: Path | None = None


def build_graph(
    catalog: CatalogData,
    *,
    dialect: str,
    options: GraphOptions | None = None,
    now: datetime | None = None,
) -> GraphResult:
    """Pure: catalog rows in, validated-shape graph out.

    Imports no database driver and no network code, so ``scan-files``, ``scan-dbt``, the
    hosted parse step and tests can call it with nothing installed but the parser."""
    return _build_graph(catalog, replace(options or GraphOptions(), dialect=dialect), now=now)


def run_scan(
    source: CatalogSource, settings: ScanSettings, *, now: datetime | None = None
) -> GraphResult:
    data = source.read(
        schemas=list(settings.graph.schemas),
        row_counts=settings.graph.row_counts,
        max_objects=settings.max_objects,
    )
    if settings.dump_catalog is not None:
        write_snapshot(data, settings.dump_catalog)
    result = build_graph(data, dialect=settings.graph.dialect, options=settings.graph, now=now)
    validate_graph(result.graph)
    return result


def write_graph(result: GraphResult, output: Path) -> None:
    text = json.dumps(result.graph, indent=2, ensure_ascii=False)
    output.write_bytes((text + "\n").encode("utf-8"))  # LF endings on every platform
