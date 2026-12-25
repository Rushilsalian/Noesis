"""Regenerate tests/fixtures/{mysql,oracle,snowflake}/{catalog,lineage}.json.

Run from tools/lineage-cli:  uv run python tests/regen_dialects.py
Review the diff: the golden files are what test_dialects.py compares against.
"""

from __future__ import annotations

import json
import sys
from datetime import UTC, datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from dialect_fixtures import mysql_catalog, oracle_catalog, snowflake_catalog
from noesis_lineage.catalog.snapshot import SnapshotCatalogSource, snapshot_to_dict
from noesis_lineage.graph import GraphOptions
from noesis_lineage.scan import build_graph

FIXTURES = Path(__file__).parent / "fixtures"
NOW = datetime(2026, 12, 1, 12, 0, 0, tzinfo=UTC)
BUILDERS = {"mysql": mysql_catalog, "oracle": oracle_catalog, "snowflake": snowflake_catalog}


def _write(path: Path, value: object) -> None:
    path.write_bytes((json.dumps(value, indent=2, ensure_ascii=False) + "\n").encode("utf-8"))


def main() -> None:
    for dialect, build in BUILDERS.items():
        data = build()
        folder = FIXTURES / dialect
        folder.mkdir(parents=True, exist_ok=True)
        _write(folder / "catalog.json", snapshot_to_dict(data))
        data = SnapshotCatalogSource([folder / "catalog.json"]).read(
            schemas=[], row_counts=False, max_objects=100_000
        )
        graph = build_graph(data, dialect=dialect, options=GraphOptions(), now=NOW).graph
        _write(folder / "lineage.json", graph)
        print(dialect, graph["meta"]["parseSummary"], len(graph["nodes"]), len(graph["edges"]))


if __name__ == "__main__":
    main()
