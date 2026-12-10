"""Default API URL and the issuer check (app.usenoesis.dev and lineage.usenoesis.dev are one issuer)."""

from __future__ import annotations

from pathlib import Path

import pytest

from noesis_lineage.share import auth

APP = "https://app.usenoesis.dev"
LINEAGE = "https://lineage.usenoesis.dev"
TOKEN = "nlc_" + "A1b2C3d4" * 4
FAR = "2099-01-01T00:00:00+00:00"


def test_default_url_is_lineage_host(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("NOESIS_API_URL", raising=False)
    assert auth.DEFAULT_API_URL == LINEAGE
    assert auth.api_base_url() == LINEAGE


def test_env_override_still_works(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("NOESIS_API_URL", "https://staging.example.test/")
    assert auth.api_base_url() == "https://staging.example.test"
    monkeypatch.setenv("NOESIS_API_URL", APP)
    assert auth.api_base_url() == APP


@pytest.mark.parametrize(("stored", "base"), [(APP, LINEAGE), (LINEAGE, APP), (APP, APP)])
def test_same_issuer_accepts_the_two_noesis_hosts(stored: str, base: str) -> None:
    assert auth.same_issuer(stored, base)


@pytest.mark.parametrize(
    "other",
    [
        "https://lineage.usenoesis.dev.evil.com",
        "https://evil.com/lineage.usenoesis.dev",
        "https://lineage.usenoesis.dev@evil.com",
        "https://evil.com@lineage.usenoesis.dev",
        "https://xlineage.usenoesis.dev",
        "https://sub.lineage.usenoesis.dev",
        "https://other.usenoesis.dev",
        "https://usenoesis.dev",
        "http://lineage.usenoesis.dev",
        "http://app.usenoesis.dev",
        "https://lineage.usenoesis.dev:8443",
        "https://app.usenoesis.dev:444",
        "https://lineage.usenoesis.dev:443",
        "https://lineage.usenoesis.dev/path",
        "https://lineage.usenoesis.dev?x=1",
        "https://lineage.usenoesis.dev:bad",
        "",
        # Parser differentials: httpx would connect to evil.com for the first two.
        "https://lineage.usenoesis.dev\\@evil.com",
        "https://lineage.usenoesis.dev%2f@evil.com",
        "https://LINEAGE.usenoesis.dev",
        "https://lineage.usenoesis.dev.",
        "https://lineage\u3002usenoesis\u3002dev",
        "https://\uff4cineage.usenoesis.dev",
        "https://[::1]",
        "https://xn--lineage-.usenoesis.dev",
    ],
)
@pytest.mark.parametrize("known", [APP, LINEAGE])
def test_same_issuer_rejects_everything_else(known: str, other: str) -> None:
    assert not auth.same_issuer(other, known)
    assert not auth.same_issuer(known, other)


def _store(base: str) -> None:
    auth.save_credentials(TOKEN, FAR, base)


@pytest.mark.parametrize(("stored", "base"), [(APP, LINEAGE), (LINEAGE, APP)])
def test_old_and_new_logins_are_accepted(isolated: Path, stored: str, base: str) -> None:
    _store(stored)
    assert auth.load_credentials(base).token == TOKEN


@pytest.mark.parametrize(
    "stored",
    [
        "https://lineage.usenoesis.dev.evil.com",
        "http://lineage.usenoesis.dev",
        "https://lineage.usenoesis.dev:8443",
        "https://evil.example.test",
    ],
)
def test_logins_from_other_hosts_are_rejected(isolated: Path, stored: str) -> None:
    _store(stored)
    with pytest.raises(auth.ShareError, match="belongs to"):
        auth.load_credentials(LINEAGE)
