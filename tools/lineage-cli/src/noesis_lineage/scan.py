"""Scan orchestration: read a catalog, build the graph, validate it."""

from __future__ import annotations

import json
from collections.abc import Callable, Iterator
from dataclasses import dataclass, replace
from datetime import datetime
from pathlib import Path
from typing import Any

from noesis_lineage.catalog.snapshot import write_snapshot
from noesis_lineage.catalog.source import DEFAULT_MAX_OBJECTS, CatalogData, CatalogSource
from noesis_lineage.graph import GraphOptions, GraphResult
from noesis_lineage.graph import build_graph as _build_graph
from noesis_lineage.validate import validate_graph

PROGRESS_EVERY = 1_000


@dataclass(frozen=True, slots=True)
class ScanSettings:
    graph: GraphOptions
    max_objects: int = DEFAULT_MAX_OBJECTS
    dump_catalog: Path | None = None


def build_graph(
    catalog: CatalogData,
    *,
    dialect: str,
    options: GraphOptions | None = None,
    now: datetime | None = None,
    on_progress: Callable[[int, int], None] | None = None,
) -> GraphResult:
    """Pure: catalog rows in, validated-shape graph out.

    Imports no database driver and no network code, so ``scan-files``, ``scan-dbt``, the
    hosted parse step and tests can call it with nothing installed but the parser."""
    return _build_graph(
        catalog,
        replace(options or GraphOptions(), dialect=dialect),
        now=now,
        on_progress=on_progress,
    )


def run_scan(
    source: CatalogSource,
    settings: ScanSettings,
    *,
    now: datetime | None = None,
    report: Callable[[str], None] | None = None,
) -> GraphResult:
    say = report or (lambda _: None)
    data = source.read(
        schemas=list(settings.graph.schemas),
        row_counts=settings.graph.row_counts,
        max_objects=settings.max_objects,
    )
    if settings.dump_catalog is not None:
        write_snapshot(data, settings.dump_catalog)
    sizes = (len(data.objects), len(data.columns), len(data.modules))
    say("Read {} objects, {} columns, {} modules".format(*sizes))

    def on_progress(done: int, total: int) -> None:
        if done % PROGRESS_EVERY == 0:
            say(f"Parsed {done} of {total} modules")

    result = build_graph(
        data,
        dialect=settings.graph.dialect,
        options=settings.graph,
        now=now,
        on_progress=on_progress,
    )
    validate_graph(result.graph)
    return result


# Above this many records the file has one record per line instead of one value per line: less
# than half the size, still diffable, and written without building the whole text in memory.
COMPACT_ABOVE = 20_000
_LISTS = ("nodes", "edges", "columnEdges", "rules")


def _lines(graph: dict[str, Any]) -> Iterator[str]:
    yield "{"
    for i, (key, value) in enumerate(graph.items()):
        yield f"{',' if i else ''}\n  {json.dumps(key)}: "
        if not isinstance(value, list) or not value:
            yield json.dumps(value, ensure_ascii=False)
            continue
        yield "["
        for j, item in enumerate(value):
            text = json.dumps(item, ensure_ascii=False, separators=(",", ":"))
            yield f"{',' if j else ''}\n    {text}"
        yield "\n  ]"
    yield "\n}\n"


def write_graph(result: GraphResult, output: Path) -> None:
    """LF endings on every platform. A failed write never leaves a cut-off file behind."""
    graph = result.graph
    partial = output.with_name(output.name + ".partial")
    try:
        with partial.open("w", encoding="utf-8", newline="\n") as out:
            if sum(len(graph.get(key, ())) for key in _LISTS) > COMPACT_ABOVE:
                out.writelines(_lines(graph))
            else:
                out.write(json.dumps(graph, indent=2, ensure_ascii=False) + "\n")
        partial.replace(output)
    finally:
        partial.unlink(missing_ok=True)
