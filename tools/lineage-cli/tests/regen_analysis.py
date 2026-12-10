"""Rewrite the expected outputs in tests/fixtures/{diff,merge,unused} from their inputs.

Run ``uv run python tests/regen_analysis.py`` after an intentional behaviour change, then review
the git diff by hand: the Vitest parity tests read the same files.
"""

from __future__ import annotations

import json
from pathlib import Path

from noesis_lineage.analysis import load_graph, to_json
from noesis_lineage.diff import diff_graphs
from noesis_lineage.merge import merge_graphs
from noesis_lineage.unused import find_unused, read_ignore_file

FIXTURES = Path(__file__).parent / "fixtures"


def _cases(kind: str) -> list[dict[str, object]]:
    data = json.loads((FIXTURES / kind / "cases.json").read_text(encoding="utf-8"))
    cases: list[dict[str, object]] = data["cases"]
    return cases


def write(path: Path, text: str) -> None:
    path.write_bytes(text.encode("utf-8"))


def main() -> None:
    root = FIXTURES / "diff"
    for case in _cases("diff"):
        result = diff_graphs(load_graph(root / str(case["a"])), load_graph(root / str(case["b"])))
        write(root / str(case["expected"]), to_json(result))
    root = FIXTURES / "merge"
    for case in _cases("merge"):
        if "expected" in case:
            inputs = [(load_graph(root / i["file"]), i["alias"]) for i in case["inputs"]]  # type: ignore[attr-defined]
            write(root / str(case["expected"]), to_json(merge_graphs(inputs)))
    root = FIXTURES / "unused"
    for case in _cases("unused"):
        ignore = [*read_ignore_file(root / str(case["ignoreFile"]))] if "ignoreFile" in case else []
        excl = tuple(case.get("excludeSchema", []))  # type: ignore[call-overload]
        report = find_unused(
            load_graph(root / str(case["input"])), exclude_schemas=excl, ignore=ignore
        )
        write(root / str(case["expected"]), to_json(report))


if __name__ == "__main__":
    main()
