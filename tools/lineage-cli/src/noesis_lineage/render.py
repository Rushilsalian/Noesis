"""``render``: embed a validated graph into the packaged single-file viewer.

The viewer is shipped as ``viewer/viewer.html`` with an empty
``<script id="noesis-lineage-data" type="application/json"></script>`` placeholder and a CSP meta
tag that forbids every network request. We only ever fill the placeholder.
"""

from __future__ import annotations

import hashlib
import json
from importlib import resources
from pathlib import Path
from typing import Any

from noesis_lineage.validate import validate_graph

PLACEHOLDER = '<script id="noesis-lineage-data" type="application/json"></script>'
_ESCAPES = {
    "<": "\\u003c",
    ">": "\\u003e",
    "&": "\\u0026",
    "\u2028": "\\u2028",
    "\u2029": "\\u2029",
}


class RenderError(Exception):
    """The viewer or the input could not be rendered."""


def escape_json_for_script(text: str) -> str:
    """Escape characters that could end or confuse an inline <script> block."""
    return "".join(_ESCAPES.get(ch, ch) for ch in text)


def load_viewer() -> str:
    """Read the packaged viewer and verify it against ``viewer.sha256``."""
    pkg = resources.files("noesis_lineage").joinpath("viewer")
    try:
        data = pkg.joinpath("viewer.html").read_bytes()
        expected = pkg.joinpath("viewer.sha256").read_text(encoding="utf-8").split()[0].lower()
    except (FileNotFoundError, IndexError, OSError):
        raise RenderError("The packaged viewer is missing; reinstall noesis-lineage.") from None
    if hashlib.sha256(data).hexdigest() != expected:
        raise RenderError(
            "The packaged viewer does not match viewer.sha256; reinstall noesis-lineage."
        )
    html = data.decode("utf-8")
    if html.count(PLACEHOLDER) != 1:
        raise RenderError("The packaged viewer has no data placeholder.")
    return html


def render_html(graph: dict[str, Any]) -> str:
    validate_graph(graph)
    html = load_viewer()
    payload = escape_json_for_script(json.dumps(graph, ensure_ascii=False, separators=(",", ":")))
    start, _, end = html.partition(PLACEHOLDER)
    return (
        f'{start}<script id="noesis-lineage-data" type="application/json">{payload}</script>{end}'
    )


def render_file(source: Path, output: Path) -> None:
    try:
        graph = json.loads(source.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise RenderError(f"Could not read {source}: {type(exc).__name__}") from None
    if not isinstance(graph, dict):
        raise RenderError("lineage.json must contain a JSON object.")
    output.write_bytes(render_html(graph).encode("utf-8"))
