"""Live tests against a real SQL Server (AdventureWorks2022 + tests/fixtures/legacy.sql).

Skipped by default (``-m 'not live_mssql'``). Run with ``uv run pytest -m live_mssql``.
Settings come from NOESIS_MSSQL_SERVER / _DATABASE / _USER / _PASSWORD in the environment or in
the git-ignored ``tools/lineage-cli/.env.local``. Values are never printed.
"""

from __future__ import annotations

import os
import threading
from pathlib import Path
from typing import Any

import pytest

from conftest import FIXED_NOW, scan_fixtures
from noesis_lineage.catalog.mssql import ConnectionSettings, MssqlCatalogSource
from noesis_lineage.graph import GraphOptions
from noesis_lineage.scan import ScanSettings, run_scan

pytestmark = pytest.mark.live_mssql

ENV_FILE = Path(__file__).parent.parent / ".env.local"


def _env() -> dict[str, str]:
    values: dict[str, str] = {}
    if ENV_FILE.exists():
        for raw in ENV_FILE.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if line and not line.startswith("#") and "=" in line:
                key, _, value = line.partition("=")
                values[key.strip()] = value.strip().strip("\"'")
    for key in list(os.environ):
        if key.startswith("NOESIS_MSSQL_"):
            values[key] = os.environ[key]
    return values


@pytest.fixture(scope="module")
def settings() -> ConnectionSettings:
    env = _env()
    missing = [
        k
        for k in ("NOESIS_MSSQL_SERVER", "NOESIS_MSSQL_USER", "NOESIS_MSSQL_PASSWORD")
        if k not in env
    ]
    if missing:
        pytest.skip(f"live SQL Server settings missing: {', '.join(missing)}")
    server = env["NOESIS_MSSQL_SERVER"]
    return ConnectionSettings(
        server=server,
        database=env.get("NOESIS_MSSQL_DATABASE", "AdventureWorks2022"),
        user=env["NOESIS_MSSQL_USER"],
        password=env["NOESIS_MSSQL_PASSWORD"],
        trust_server_certificate=server.split(",")[0].lower() in {"localhost", "127.0.0.1", "."},
    )


def _legacy_summary(graph: dict[str, Any]) -> dict[str, Any]:
    nodes = {n["id"]: n for n in graph["nodes"] if n["schema"].lower() == "legacy"}
    statuses = {i: n.get("parseStatus") for i, n in nodes.items() if n["type"] != "table"}
    codes = {
        i: sorted(x["code"] for x in n.get("parseIssues", []))
        for i, n in nodes.items()
        if n["type"] != "table"
    }
    edges = {
        e["id"]
        for e in graph["edges"]
        if e["kind"] != "fk" and (e["to"] in nodes or e["from"] in nodes) and "legacy" in e["id"]
    }
    return {"statuses": statuses, "codes": codes, "edges": edges}


def test_live_scan_matches_snapshot_scan(settings: ConnectionSettings) -> None:
    live = run_scan(
        MssqlCatalogSource(settings),
        ScanSettings(GraphOptions(schemas=("legacy",))),
        now=FIXED_NOW,
    ).graph
    # legacy_linked.sql cannot be applied without a linked server, so it is not in the live DB
    snapshot = scan_fixtures(GraphOptions(schemas=("legacy",)), include_linked=False).graph
    got, want = _legacy_summary(live), _legacy_summary(snapshot)
    assert got["statuses"] == want["statuses"]
    assert got["codes"] == want["codes"]
    assert got["edges"] == want["edges"]
    ok = list(got["statuses"].values()).count("ok")
    parseable = len(got["statuses"]) - sum("encrypted" in c for c in got["codes"].values())
    assert ok / parseable >= 0.9


def test_live_full_scan_is_valid_and_sockets_only_target_the_server(
    settings: ConnectionSettings,
) -> None:
    psutil = pytest.importorskip("psutil")
    host, _, port_text = settings.server.partition(",")
    port = int(port_text) if port_text else 1433
    allowed_hosts = {host.lower(), "localhost", "127.0.0.1", "::1"}
    seen: set[tuple[str, int]] = set()
    stop = threading.Event()

    def sample() -> None:
        proc = psutil.Process()
        while not stop.is_set():
            for conn in proc.net_connections(kind="inet"):
                if conn.raddr:
                    seen.add((str(conn.raddr.ip), int(conn.raddr.port)))
            stop.wait(0.02)

    thread = threading.Thread(target=sample, daemon=True)
    thread.start()
    try:
        result = run_scan(MssqlCatalogSource(settings), ScanSettings(GraphOptions(row_counts=True)))
    finally:
        stop.set()
        thread.join()
    assert result.graph["nodes"]
    for ip, remote_port in seen:
        assert remote_port == port, f"unexpected remote port {remote_port}"
        assert ip in allowed_hosts or ip.startswith("127.") or ip == "::1" or host.lower() == ip
