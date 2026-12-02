"""Regenerate tests/fixtures/expected/lineage.json from the offline snapshot scan.

Run from tools/lineage-cli:  uv run python tests/regen_golden.py
Review the diff: the golden file is also parsed by Vitest (packages/shared).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from conftest import FIXTURES, scan_fixtures


def main() -> None:
    graph = scan_fixtures().graph
    target = FIXTURES / "expected" / "lineage.json"
    text = json.dumps(graph, indent=2, ensure_ascii=False) + "\n"
    target.write_bytes(text.encode("utf-8"))
    print(f"wrote {target} ({len(graph['nodes'])} nodes, {len(graph['edges'])} edges)")


if __name__ == "__main__":
    main()
