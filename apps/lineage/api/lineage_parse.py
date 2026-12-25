"""Stateless Lineage parse function (spec docs/specs/lineage-platform.md section 5.3 step 3).

POST only, HMAC authenticated. It downloads a catalog snapshot from a Supabase signed download URL,
builds the lineage graph with the CLI core, and PUTs the graph JSON to a Supabase signed upload URL.
It has no database access and holds no credentials other than the shared HMAC secret.

Env:
  NOESIS_LINEAGE_PARSE_SECRET  shared HMAC secret (missing -> 500, fail closed)
  SUPABASE_URL                 its host (exact match, https, port 443) is the only allowed host
  NOESIS_LINEAGE_PARSE_TEST_HOSTS
      Comma separated ``host:port`` entries (plain http allowed) that replace the allow-list so
      tests can use a local server. Honoured ONLY when none of ``VERCEL``, ``VERCEL_ENV`` is set and
      ``NODE_ENV`` is not ``production``; otherwise it is ignored.

Signature: ``x-noesis-signature`` = hex HMAC-SHA256(secret, f"{ts}.{raw_body}") and
``x-noesis-timestamp`` = unix seconds, within +-60 s of the server clock.

Logs carry only the job id, counts, durations and error codes (URLs hold tokens; never log them).
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

SECRET_ENV = "NOESIS_LINEAGE_PARSE_SECRET"
TEST_HOSTS_ENV = "NOESIS_LINEAGE_PARSE_TEST_HOSTS"
MAX_SKEW_SECONDS = 60
MAX_REQUEST_BYTES = 64 * 1024
MAX_CATALOG_BYTES = 25 * 1024 * 1024
MAX_RESULT_BYTES = 20 * 1024 * 1024  # REPORT_MAX_BYTES in packages/shared
MAX_MODULES_LIMIT = 5000
# Well below the Node caller's 55 s timeout (which must still download and validate the result
# within its own 60 s maxDuration), so this function always gives up first and never uploads a
# result for a scan Node has already failed (security re-review Low 1, code review 5).
TOTAL_BUDGET_SECONDS = 40.0
SOCKET_TIMEOUT_SECONDS = 15.0
DOWNLOAD_PREFIX = "/storage/v1/object/sign/"
UPLOAD_PREFIX = "/storage/v1/object/upload/sign/"
_CHILD_ENV_KEYS = ("PATH", "PYTHONPATH", "LD_LIBRARY_PATH", "LANG", "LC_ALL", "TMPDIR")
DIALECTS = frozenset({"tsql", "postgres", "mysql", "oracle", "snowflake", "ansi"})

log = logging.getLogger("lineage_parse")
if not log.handlers:
    logging.basicConfig(level=logging.INFO, format="%(message)s")


class ParseError(Exception):
    """A request failure mapped to an HTTP status and a stable code."""

    def __init__(self, status: int, code: str) -> None:
        super().__init__(code)
        self.status = status
        self.code = code


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args: Any, **kwargs: Any) -> None:
        return None


def _opener() -> urllib.request.OpenerDirector:
    # No proxies, no redirects: a redirect could leave the allow-listed host.
    return urllib.request.build_opener(urllib.request.ProxyHandler({}), _NoRedirect())


def verify_signature(secret: str, timestamp: str, body: bytes, signature: str, now: float) -> bool:
    try:
        ts = int(timestamp)
    except ValueError:
        return False
    expected = hmac.new(
        secret.encode(), timestamp.encode() + b"." + body, hashlib.sha256
    ).hexdigest()
    ok = hmac.compare_digest(expected.encode(), signature.strip().lower().encode())
    return ok and abs(now - ts) <= MAX_SKEW_SECONDS


def _allowed_hosts() -> tuple[set[tuple[str, int, str]], bool]:
    """Return ({(scheme, host, port)}, is_test_override)."""
    override = os.environ.get(TEST_HOSTS_ENV)
    on_vercel = (
        os.environ.get("VERCEL")
        or os.environ.get("VERCEL_ENV")
        or os.environ.get("NODE_ENV") == "production"
    )
    if override and not on_vercel:
        allowed: set[tuple[str, int, str]] = set()
        for entry in override.split(","):
            host, _, port = entry.strip().rpartition(":")
            if host and port.isdigit():
                allowed.add(("http", int(port), host.lower()))
        return allowed, True
    host = (urlsplit(os.environ.get("SUPABASE_URL", "")).hostname or "").lower()
    return ({("https", 443, host)} if host else set()), False


def check_url(url: str, prefix: str) -> str:
    """Return ``url`` if it targets an allow-listed host and path prefix, else raise 400."""
    allowed, _ = _allowed_hosts()
    try:
        parts = urlsplit(url)
        port = parts.port
    except ValueError:
        raise ParseError(400, "invalid_url") from None
    host = (parts.hostname or "").lower()
    if parts.username is not None or parts.password is not None or parts.fragment:
        raise ParseError(400, "invalid_url")
    port = port or (443 if parts.scheme == "https" else 80)
    if (parts.scheme, port, host) not in allowed:
        raise ParseError(400, "host_not_allowed")
    if not parts.path.startswith(prefix) or ".." in parts.path.split("/"):
        raise ParseError(400, "path_not_allowed")
    return url


def fetch_catalog(url: str, deadline: float) -> bytes:
    request = urllib.request.Request(url, method="GET")
    try:
        with _opener().open(request, timeout=_timeout(deadline)) as resp:
            if resp.status != 200:
                raise ParseError(502, "catalog_fetch_failed")
            declared = resp.headers.get("Content-Length")
            if declared and declared.isdigit() and int(declared) > MAX_CATALOG_BYTES:
                raise ParseError(502, "catalog_too_large")
            chunks: list[bytes] = []
            total = 0
            while True:
                if time.monotonic() > deadline:
                    raise TimeoutError
                chunk = resp.read(64 * 1024)
                if not chunk:
                    break
                total += len(chunk)
                if total > MAX_CATALOG_BYTES:
                    raise ParseError(502, "catalog_too_large")
                chunks.append(chunk)
            return b"".join(chunks)
    except urllib.error.URLError as exc:
        if isinstance(exc.reason, TimeoutError | socket.timeout):
            raise TimeoutError from None
        raise ParseError(502, "catalog_fetch_failed") from None


def upload_result(url: str, payload: bytes, deadline: float) -> None:
    request = urllib.request.Request(
        url,
        data=payload,
        method="PUT",
        headers={"Content-Type": "application/json", "x-upsert": "true"},
    )
    try:
        with _opener().open(request, timeout=_timeout(deadline)) as resp:
            if not 200 <= resp.status < 300:
                raise ParseError(502, "upload_failed")
    except urllib.error.URLError as exc:
        if isinstance(exc.reason, TimeoutError | socket.timeout):
            raise TimeoutError from None
        raise ParseError(502, "upload_failed") from None


def _timeout(deadline: float, cap: float = SOCKET_TIMEOUT_SECONDS) -> float:
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise TimeoutError
    return min(cap, remaining)


def _validate_request(raw: bytes) -> dict[str, Any]:
    try:
        body = json.loads(raw)
    except ValueError:
        raise ParseError(400, "invalid_body") from None
    if not isinstance(body, dict) or set(body) != {
        "jobId",
        "dialect",
        "catalogUrl",
        "resultUploadUrl",
        "maxModules",
    }:
        raise ParseError(400, "invalid_body")
    max_modules = body["maxModules"]
    if (
        not isinstance(body["jobId"], str)
        or not _is_uuid(body["jobId"])
        or body["dialect"] not in DIALECTS
        or not isinstance(body["catalogUrl"], str)
        or not isinstance(body["resultUploadUrl"], str)
        or isinstance(max_modules, bool)
        or not isinstance(max_modules, int)
        or not 1 <= max_modules <= MAX_MODULES_LIMIT
    ):
        raise ParseError(400, "invalid_body")
    return body


def _is_uuid(value: str) -> bool:
    import uuid

    try:
        return str(uuid.UUID(value)) == value.lower()
    except ValueError:
        return False


# Runs in a child interpreter (same sys.executable, hence the same site-packages) so a deadline
# can kill it. argv: catalog path, dialect, max modules, output path. Exit 3 = too many modules.
CHILD_CODE = """
import json, sys
from noesis_lineage.catalog.snapshot import SnapshotCatalogSource
from noesis_lineage.graph import GraphOptions, build_graph
from noesis_lineage.validate import validate_graph
catalog, dialect, max_modules, out = sys.argv[1:5]
data = SnapshotCatalogSource([__import__("pathlib").Path(catalog)]).read(
    schemas=[], row_counts=False, max_objects=50000
)
if len(data.modules) + len(data.triggers) > int(max_modules):
    sys.exit(3)
graph = build_graph(
    data, GraphOptions(dialect=dialect, include_sql=False, include_names=False)
).graph
validate_graph(graph)
with open(out, "w", encoding="utf-8") as fh:
    json.dump(graph, fh, ensure_ascii=False, separators=(",", ":"))
"""


def _run_build(catalog: bytes, dialect: str, max_modules: int, deadline: float) -> bytes:
    """Build the graph in a child process; return the compact graph JSON bytes.

    subprocess.run kills the child when the timeout expires (no multiprocessing: /dev/shm may be
    missing on Vercel). Child output is discarded because parser errors can contain object names.
    """
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "catalog.json"
        out = Path(tmp) / "graph.json"
        src.write_bytes(catalog)
        try:
            proc = subprocess.run(
                [
                    sys.executable,
                    # -P, not -I: -I also drops PYTHONPATH, through which the Vercel
                    # runtime exposes the installed packages (verified on a preview: with
                    # -I the child cannot import noesis_lineage). -P still keeps the
                    # working directory off sys.path, and cwd is the private temp dir.
                    "-P",
                    "-c",
                    CHILD_CODE,
                    str(src),
                    dialect,
                    str(max_modules),
                    str(out),
                ],
                stdin=subprocess.DEVNULL,
                cwd=tmp,
                # Only what the child needs: it must not inherit NOESIS_LINEAGE_PARSE_SECRET.
                env={k: os.environ[k] for k in _CHILD_ENV_KEYS if k in os.environ},
                capture_output=True,
                timeout=_timeout(deadline, cap=TOTAL_BUDGET_SECONDS),
                check=False,
            )
        except subprocess.TimeoutExpired:
            raise TimeoutError from None
        if proc.returncode == 3:
            raise ParseError(422, "too_many_modules")
        if proc.returncode != 0 or not out.exists():
            raise ParseError(502, "parse_failed")
        if out.stat().st_size > MAX_RESULT_BYTES:
            raise ParseError(502, "result_too_large")
        return out.read_bytes()


def process(
    raw: bytes, headers: dict[str, str], now: float | None = None
) -> tuple[int, dict[str, Any]]:
    started = time.monotonic()
    deadline = started + TOTAL_BUDGET_SECONDS
    secret = os.environ.get(SECRET_ENV)
    if not secret:
        return 500, {"error": "not_configured"}
    if not verify_signature(
        secret,
        headers.get("x-noesis-timestamp", ""),
        raw,
        headers.get("x-noesis-signature", ""),
        time.time() if now is None else now,
    ):
        return 401, {"error": "unauthorized"}
    job_id = "unknown"
    try:
        body = _validate_request(raw)
        job_id = body["jobId"]
        catalog_url = check_url(body["catalogUrl"], DOWNLOAD_PREFIX)
        upload_url = check_url(body["resultUploadUrl"], UPLOAD_PREFIX)
        catalog = fetch_catalog(catalog_url, deadline)
        payload = _run_build(catalog, body["dialect"], body["maxModules"], deadline)
        graph = json.loads(payload)
        upload_result(upload_url, payload, deadline)
    except ParseError as exc:
        _log(job_id, started, exc.code)
        if exc.status in (400, 413):
            return exc.status, {"error": exc.code}
        return exc.status, _failure(job_id, "parse_failed")
    except TimeoutError:
        _log(job_id, started, "parse_timeout")
        return 504, _failure(job_id, "parse_timeout")
    except Exception as exc:
        _log(job_id, started, "parse_failed:" + type(exc).__name__)
        return 502, _failure(job_id, "parse_failed")
    summary = graph["meta"]["parseSummary"]
    response = {
        "jobId": job_id,
        "ok": True,
        "objectCount": len(graph["nodes"]),
        "sha256": hashlib.sha256(payload).hexdigest(),
        "sizeBytes": len(payload),
        "parseSummary": {k: int(summary[k]) for k in ("ok", "partial", "failed")},
    }
    log.info(
        json.dumps(
            {
                "jobId": job_id,
                "objects": response["objectCount"],
                "bytes": len(payload),
                "ms": int((time.monotonic() - started) * 1000),
            }
        )
    )
    return 200, response


def _failure(job_id: str, code: str) -> dict[str, Any]:
    return {
        "jobId": job_id,
        "ok": False,
        "objectCount": 0,
        "parseSummary": {"ok": 0, "partial": 0, "failed": 0},
        "errorCode": code,
    }


def _log(job_id: str, started: float, code: str) -> None:
    log.warning(
        json.dumps({"jobId": job_id, "error": code, "ms": int((time.monotonic() - started) * 1000)})
    )


class handler(BaseHTTPRequestHandler):
    def _send(self, status: int, payload: dict[str, Any]) -> None:
        out = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(out)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(out)

    def do_POST(self) -> None:
        length = self.headers.get("Content-Length", "")
        if not length.isdigit() or int(length) > MAX_REQUEST_BYTES:
            self._send(413, {"error": "invalid_body"})
            return
        raw = self.rfile.read(int(length))
        headers = {
            "x-noesis-signature": self.headers.get("x-noesis-signature", ""),
            "x-noesis-timestamp": self.headers.get("x-noesis-timestamp", ""),
        }
        status, payload = process(raw, headers)
        self._send(status, payload)

    def _not_allowed(self) -> None:
        self._send(405, {"error": "method_not_allowed"})

    do_GET = do_PUT = do_DELETE = do_PATCH = do_HEAD = _not_allowed

    def log_message(self, format: str, *args: Any) -> None:
        return  # request lines can carry tokens
