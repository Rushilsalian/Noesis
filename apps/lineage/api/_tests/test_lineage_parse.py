"""Tests for api/lineage_parse.py.

Run: cd tools/lineage-cli && uv run pytest ../../apps/lineage/api/_tests
"""
# ruff: noqa: PT018

from __future__ import annotations

import hashlib
import hmac
import importlib.util
import json
import threading
import uuid
from collections.abc import Iterator
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest

from noesis_lineage.validate import validate_graph

API = Path(__file__).resolve().parents[1] / "lineage_parse.py"
FIXTURE = (
    Path(__file__).resolve().parents[4]
    / "tools/lineage-cli/tests/fixtures/catalog/adventureworks.json"
)
SECRET = "test-secret"
NOW = 1_700_000_000
DL = "/storage/v1/object/sign/b/c.json?token=t"
UL = "/storage/v1/object/upload/sign/b/r.json?token=t"


@pytest.fixture(scope="module")
def mod() -> ModuleType:
    spec = importlib.util.spec_from_file_location("lineage_parse", API)
    assert spec and spec.loader
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class Fake:
    def __init__(self) -> None:
        self.catalog = FIXTURE.read_bytes()
        self.puts: list[tuple[str, dict[str, str], bytes]] = []
        self.redirect = False
        self.port = 0


@pytest.fixture
def fake(monkeypatch: pytest.MonkeyPatch) -> Iterator[Fake]:
    state = Fake()

    class H(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            if state.redirect:
                self.send_response(302)
                self.send_header("Location", f"http://127.0.0.1:{state.port}{DL}")
                self.end_headers()
                return
            self.send_response(200)
            self.send_header("Content-Length", str(len(state.catalog)))
            self.end_headers()
            self.wfile.write(state.catalog)

        def do_PUT(self) -> None:
            body = self.rfile.read(int(self.headers["Content-Length"]))
            state.puts.append((self.path, {k.lower(): v for k, v in self.headers.items()}, body))
            self.send_response(200)
            self.send_header("Content-Length", "2")
            self.end_headers()
            self.wfile.write(b"{}")

        def log_message(self, *a: Any) -> None:
            pass

    srv = ThreadingHTTPServer(("127.0.0.1", 0), H)
    state.port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    monkeypatch.setenv("NOESIS_LINEAGE_PARSE_SECRET", SECRET)
    monkeypatch.setenv("NOESIS_LINEAGE_PARSE_TEST_HOSTS", f"127.0.0.1:{state.port}")
    for var in ("VERCEL", "VERCEL_ENV", "NODE_ENV"):
        monkeypatch.delenv(var, raising=False)
    yield state
    srv.shutdown()


def call(
    mod: ModuleType,
    body: dict[str, Any] | bytes,
    *,
    ts: int = NOW,
    sig: str | None = None,
    port: int = 0,
    now: float = NOW,
) -> tuple[int, dict[str, Any]]:
    raw = body if isinstance(body, bytes) else json.dumps(body).encode()
    good = hmac.new(SECRET.encode(), f"{ts}.".encode() + raw, hashlib.sha256).hexdigest()
    headers = {"x-noesis-timestamp": str(ts), "x-noesis-signature": sig or good}
    return mod.process(raw, headers, now=now)  # type: ignore[no-any-return]


def req(port: int, **over: Any) -> dict[str, Any]:
    base = f"http://127.0.0.1:{port}"
    r = {
        "jobId": str(uuid.uuid4()),
        "dialect": "tsql",
        "catalogUrl": base + DL,
        "resultUploadUrl": base + UL,
        "maxModules": 5000,
    }
    return r | over


def test_signature_vector(mod: ModuleType) -> None:
    sig = hmac.new(b"test-secret", b'1700000000.{"jobId":"x"}', hashlib.sha256).hexdigest()
    assert sig == "124ddb44a476fd182b600aa0ae5fe1b2b96cf50acf3d880f9a1b1d51cc689d84"
    assert mod.verify_signature("test-secret", "1700000000", b'{"jobId":"x"}', sig, 1700000000)


def test_missing_secret_is_500(mod: ModuleType, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("NOESIS_LINEAGE_PARSE_SECRET", raising=False)
    assert call(mod, req(1))[0] == 500


def test_bad_signature_401(mod: ModuleType, fake: Fake) -> None:
    assert call(mod, req(fake.port), sig="0" * 64)[0] == 401


@pytest.mark.parametrize("delta", [61, -61])
def test_timestamp_skew_401(mod: ModuleType, fake: Fake, delta: int) -> None:
    assert call(mod, req(fake.port), ts=NOW + delta)[0] == 401


def test_invalid_bodies_400(mod: ModuleType, fake: Fake) -> None:
    for over in ({"maxModules": 5001}, {"dialect": "db2"}, {"jobId": "nope"}, {"maxModules": "5"}):
        assert call(mod, req(fake.port, **over))[0] == 400
    assert call(mod, req(fake.port) | {"extra": 1})[0] == 400
    assert call(mod, b"not json")[0] == 400


def test_foreign_host_refused(mod: ModuleType, fake: Fake) -> None:
    status, body = call(mod, req(fake.port, catalogUrl="http://127.0.0.1:1" + DL))
    assert (status, body["error"]) == (400, "host_not_allowed")
    status, _ = call(mod, req(fake.port, resultUploadUrl="https://evil.example" + UL))
    assert status == 400


def test_path_outside_prefix_refused(mod: ModuleType, fake: Fake) -> None:
    base = f"http://127.0.0.1:{fake.port}"
    assert call(mod, req(fake.port, catalogUrl=base + "/other"))[1]["error"] == "path_not_allowed"
    assert call(mod, req(fake.port, resultUploadUrl=base + DL))[1]["error"] == "path_not_allowed"


def test_override_ignored_on_vercel(
    mod: ModuleType, fake: Fake, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("VERCEL_ENV", "production")
    monkeypatch.setenv("SUPABASE_URL", "https://proj.supabase.co")
    assert call(mod, req(fake.port))[1]["error"] == "host_not_allowed"
    ok = "https://proj.supabase.co"
    assert mod.check_url(ok + DL, mod.DOWNLOAD_PREFIX)
    with pytest.raises(mod.ParseError):
        mod.check_url("https://proj.supabase.co:8443" + DL, mod.DOWNLOAD_PREFIX)
    with pytest.raises(mod.ParseError):
        mod.check_url("http://proj.supabase.co" + DL, mod.DOWNLOAD_PREFIX)


def test_redirect_refused(mod: ModuleType, fake: Fake) -> None:
    fake.redirect = True
    status, body = call(mod, req(fake.port))
    assert status == 502 and body["errorCode"] == "parse_failed" and not fake.puts


def test_oversize_refused(mod: ModuleType, fake: Fake, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(mod, "MAX_CATALOG_BYTES", 1000)
    status, body = call(mod, req(fake.port))
    assert status == 502 and body["errorCode"] == "parse_failed" and not fake.puts


def test_too_many_modules(mod: ModuleType, fake: Fake) -> None:
    n = len(json.loads(fake.catalog)["modules"])
    assert n > 1
    status, body = call(mod, req(fake.port, maxModules=n - 1))
    assert status == 422 and body["ok"] is False and not fake.puts


def test_happy_path(mod: ModuleType, fake: Fake) -> None:
    job = req(fake.port)
    status, body = call(mod, job)
    assert status == 200, body
    assert len(fake.puts) == 1
    path, headers, put = fake.puts[0]
    assert path == UL
    assert headers["content-type"] == "application/json" and headers["x-upsert"] == "true"
    assert body["sha256"] == hashlib.sha256(put).hexdigest()
    assert body["sizeBytes"] == len(put)
    assert body["jobId"] == job["jobId"] and body["ok"] is True
    graph = json.loads(put)
    validate_graph(graph)
    assert body["objectCount"] == len(graph["nodes"]) > 0
    assert body["parseSummary"] == graph["meta"]["parseSummary"]


def test_unparseable_catalog_is_parse_failed(mod: ModuleType, fake: Fake) -> None:
    fake.catalog = b'{"formatVersion": 99}'
    status, body = call(mod, req(fake.port))
    assert status == 502 and body["errorCode"] == "parse_failed" and not fake.puts


@pytest.mark.parametrize(
    ("var", "value"), [("VERCEL", "1"), ("VERCEL_ENV", "preview"), ("NODE_ENV", "production")]
)
def test_override_refused_when_deployed(
    mod: ModuleType, fake: Fake, monkeypatch: pytest.MonkeyPatch, var: str, value: str
) -> None:
    monkeypatch.setenv(var, value)
    monkeypatch.setenv("SUPABASE_URL", "https://proj.supabase.co")
    assert call(mod, req(fake.port))[1]["error"] == "host_not_allowed"


def test_slow_build_is_killed_504(
    mod: ModuleType, fake: Fake, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    import time

    import psutil

    pidfile = tmp_path / "pid"
    code = f"import os,time;open({str(pidfile)!r},'w').write(str(os.getpid()));time.sleep(60)"
    monkeypatch.setattr(mod, "CHILD_CODE", code)
    monkeypatch.setattr(mod, "TOTAL_BUDGET_SECONDS", 3.0)
    started = time.monotonic()
    status, body = call(mod, req(fake.port))
    assert status == 504 and body["errorCode"] == "parse_timeout"
    assert time.monotonic() - started < 10
    assert not fake.puts
    pid = int(pidfile.read_text())
    time.sleep(0.3)
    assert not psutil.pid_exists(pid)


def test_failing_child_is_parse_failed(
    mod: ModuleType, fake: Fake, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(mod, "CHILD_CODE", "import sys; sys.exit(1)")
    status, body = call(mod, req(fake.port))
    assert status == 502 and body["errorCode"] == "parse_failed"
