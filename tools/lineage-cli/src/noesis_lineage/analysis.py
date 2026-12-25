"""Shared helpers for the offline analysis commands (``diff``, ``merge``, ``unused``)."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

from noesis_lineage.validate import GraphValidationError, validate_graph

MODULE_TYPES = frozenset({"view", "procedure", "function", "trigger"})


class AnalysisInputError(Exception):
    """Invalid input (unreadable file, bad JSON, graph fails validation). The CLI exits 2."""


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def load_graph(path: Path) -> dict[str, Any]:
    """Read and validate a lineage graph; every failure becomes an :class:`AnalysisInputError`."""
    try:
        text = path.read_text(encoding="utf-8-sig")
    except OSError as exc:
        raise AnalysisInputError(f"cannot read {path}: {exc.strerror or exc}") from None
    except UnicodeDecodeError:
        raise AnalysisInputError(f"{path} is not UTF-8 text") from None
    try:
        graph = json.loads(text)
    except ValueError as exc:
        raise AnalysisInputError(f"{path} is not valid JSON: {exc}") from None
    if not isinstance(graph, dict):
        raise AnalysisInputError(f"{path} is not a lineage graph (expected a JSON object)")
    try:
        validate_graph(graph)
    except GraphValidationError as exc:
        detail = "; ".join(exc.errors[:3])
        raise AnalysisInputError(f"{path} is not a valid lineage graph: {detail}") from None
    return graph


def to_json(obj: Any) -> str:
    """Stable JSON text: insertion-ordered keys, two-space indent, trailing newline."""
    return json.dumps(obj, indent=2, ensure_ascii=False) + "\n"


def graph_dialect(graph: dict[str, Any]) -> str:
    return str(graph.get("meta", {}).get("dialect", "tsql"))
