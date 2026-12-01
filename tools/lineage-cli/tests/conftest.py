from __future__ import annotations

import socket
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, NoReturn

import pytest

from noesis_lineage.catalog.snapshot import SnapshotCatalogSource
from noesis_lineage.graph import GraphOptions, GraphResult
from noesis_lineage.scan import ScanSettings, run_scan

FIXTURES = Path(__file__).parent / "fixtures"
FIXED_NOW = datetime(2026, 12, 1, 12, 0, 0, tzinfo=UTC)


def snapshot_source() -> SnapshotCatalogSource:
    return SnapshotCatalogSource(
        [FIXTURES / "catalog" / "adventureworks.json", FIXTURES / "catalog" / "legacy.json"],
        [FIXTURES / "legacy.sql"],
    )


def scan_fixtures(options: GraphOptions | None = None) -> GraphResult:
    return run_scan(snapshot_source(), ScanSettings(options or GraphOptions()), now=FIXED_NOW)


@pytest.fixture(scope="session")
def fixture_graph() -> dict[str, Any]:
    return scan_fixtures().graph


@pytest.fixture
def no_network(monkeypatch: pytest.MonkeyPatch) -> None:
    """Fail loudly if anything tries to open a network connection."""

    def blocked(*_args: object, **_kwargs: object) -> NoReturn:
        raise AssertionError("network access attempted during a scan")

    monkeypatch.setattr(socket.socket, "connect", blocked)
    monkeypatch.setattr(socket.socket, "connect_ex", blocked)
    monkeypatch.setattr(socket, "create_connection", blocked)
    monkeypatch.setattr(socket, "getaddrinfo", blocked)
