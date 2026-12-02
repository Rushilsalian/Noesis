from __future__ import annotations

import socket
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, NoReturn

import pytest

from noesis_lineage.catalog.snapshot import SnapshotCatalogSource
from noesis_lineage.graph import GraphOptions, GraphResult
from noesis_lineage.scan import ScanSettings, run_scan
from noesis_lineage.share import auth

FIXTURES = Path(__file__).parent / "fixtures"
FIXED_NOW = datetime(2026, 12, 1, 12, 0, 0, tzinfo=UTC)


def snapshot_source(*, include_linked: bool = True) -> SnapshotCatalogSource:
    return SnapshotCatalogSource(
        [FIXTURES / "catalog" / "adventureworks.json", FIXTURES / "catalog" / "legacy.json"],
        [FIXTURES / "legacy.sql", *([FIXTURES / "legacy_linked.sql"] if include_linked else [])],
    )


def scan_fixtures(
    options: GraphOptions | None = None, *, include_linked: bool = True
) -> GraphResult:
    return run_scan(
        snapshot_source(include_linked=include_linked),
        ScanSettings(options or GraphOptions()),
        now=FIXED_NOW,
    )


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


API_BASE = "https://api.example.test"
STORED_TOKEN = "nlc_" + "A1b2C3d4" * 4


@pytest.fixture(autouse=True)
def isolated(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Path:
    cred = tmp_path / "cfg" / "credentials.json"
    monkeypatch.setattr(auth, "credentials_path", lambda: cred)
    monkeypatch.setenv("NOESIS_API_URL", API_BASE)
    monkeypatch.delenv("NOESIS_TOKEN", raising=False)
    return cred


@pytest.fixture
def logged_in(isolated: Path) -> None:
    auth.save_credentials(STORED_TOKEN, "2099-01-01T00:00:00+00:00", API_BASE)
