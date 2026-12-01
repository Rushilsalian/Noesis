"""render: escaping, CSP, round trip, viewer integrity, packaging."""

from __future__ import annotations

import copy
import hashlib
import json
import re
import zipfile
from pathlib import Path
from typing import Any

import pytest
from typer.testing import CliRunner

from conftest import FIXTURES
from noesis_lineage import render as render_module
from noesis_lineage.cli import app
from noesis_lineage.render import PLACEHOLDER, RenderError, escape_json_for_script, render_html
from noesis_lineage.validate import GraphValidationError

VIEWER_DIR = Path(render_module.__file__).parent / "viewer"
CSP = (
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
    "img-src data: blob:; worker-src blob:; connect-src 'none'"
)
DATA_RE = re.compile(
    r'<script id="noesis-lineage-data" type="application/json">(.*?)</script>', re.S
)


def golden() -> dict[str, Any]:
    return json.loads((FIXTURES / "expected" / "lineage.json").read_text(encoding="utf-8"))


def extract(html: str) -> Any:
    matches = DATA_RE.findall(html)
    assert len(matches) == 1
    return json.loads(matches[0])


def test_round_trip_extracts_the_same_json() -> None:
    graph = golden()
    assert extract(render_html(graph)) == graph


def test_csp_is_kept_and_only_the_placeholder_changes() -> None:
    html = render_html(golden())
    assert f'content="{CSP}"' in html
    original = (VIEWER_DIR / "viewer.html").read_text(encoding="utf-8")
    start, _, end = original.partition(PLACEHOLDER)
    assert html.startswith(start)
    assert html.endswith(end)


def test_script_breakout_in_a_proc_name_is_escaped() -> None:
    graph = golden()
    evil = "</script><script>alert(1)</script>&\u2028\u2029"
    proc = next(n for n in graph["nodes"] if n["type"] == "procedure")
    proc["name"] = evil
    proc["parseIssues"] = [{"code": "parse_error", "message": evil}]
    html = render_html(graph)
    payload = DATA_RE.search(html)
    assert payload is not None
    body = payload.group(1)
    for raw in ("<", ">", "&", "\u2028", "\u2029"):
        assert raw not in body
    assert html.count("</script>") == original_script_close_count()
    assert extract(html)["nodes"][graph["nodes"].index(proc)]["name"] == evil


def original_script_close_count() -> int:
    return (VIEWER_DIR / "viewer.html").read_text(encoding="utf-8").count("</script>")


def test_escape_function() -> None:
    assert escape_json_for_script('"<a>&"') == '"\\u003ca\\u003e\\u0026"'


def test_invalid_graph_is_rejected_before_rendering() -> None:
    bad = copy.deepcopy(golden())
    bad["edges"][0]["to"] = "[dbo].[missing]"
    with pytest.raises(GraphValidationError):
        render_html(bad)


def test_tampered_viewer_is_refused(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    from importlib import resources

    real = resources.files("noesis_lineage").joinpath("viewer").joinpath("viewer.html")
    fake_dir = tmp_path / "viewer"
    fake_dir.mkdir()
    (fake_dir / "viewer.html").write_bytes(real.read_bytes() + b"<!-- x -->")
    (fake_dir / "viewer.sha256").write_text((VIEWER_DIR / "viewer.sha256").read_text())

    class FakePkg:
        def joinpath(self, *parts: str) -> Path:
            return fake_dir.joinpath(*parts)

    monkeypatch.setattr(render_module.resources, "files", lambda _name: FakePkg())
    with pytest.raises(RenderError):
        render_module.load_viewer()


def test_packaged_viewer_matches_its_checksum() -> None:
    digest = hashlib.sha256((VIEWER_DIR / "viewer.html").read_bytes()).hexdigest()
    assert digest == (VIEWER_DIR / "viewer.sha256").read_text().split()[0]


def test_render_command(tmp_path: Path) -> None:
    out = tmp_path / "lineage.html"
    result = CliRunner().invoke(
        app, ["render", "-i", str(FIXTURES / "expected" / "lineage.json"), "-o", str(out)]
    )
    assert result.exit_code == 0, result.output
    assert extract(out.read_text(encoding="utf-8")) == golden()
    bad = tmp_path / "bad.json"
    bad.write_text("{}", encoding="utf-8")
    failed = CliRunner().invoke(app, ["render", "-i", str(bad), "-o", str(tmp_path / "x.html")])
    assert failed.exit_code == 2
    assert not (tmp_path / "x.html").exists()


def test_wheel_includes_the_viewer(tmp_path: Path) -> None:
    import subprocess
    import sys

    root = Path(__file__).parent.parent
    subprocess.run(
        [sys.executable, "-m", "uv", "build", "--wheel", "--out-dir", str(tmp_path)],
        cwd=root,
        check=False,
        capture_output=True,
    )
    wheels = list(tmp_path.glob("*.whl"))
    if not wheels:  # `python -m uv` is not available everywhere; fall back to the uv binary
        import shutil

        uv = shutil.which("uv")
        if uv is None:
            pytest.skip("uv not available to build the wheel")
        subprocess.run(
            [uv, "build", "--wheel", "--out-dir", str(tmp_path)],
            cwd=root,
            check=True,
            capture_output=True,
        )
        wheels = list(tmp_path.glob("*.whl"))
    with zipfile.ZipFile(wheels[0]) as zf:
        names = set(zf.namelist())
        assert "noesis_lineage/viewer/viewer.html" in names
        assert "noesis_lineage/viewer/viewer.sha256" in names
        assert "noesis_lineage/schema/lineage-graph.v1.schema.json" in names
        assert (
            hashlib.sha256(zf.read("noesis_lineage/viewer/viewer.html")).hexdigest()
            == (VIEWER_DIR / "viewer.sha256").read_text().split()[0]
        )
