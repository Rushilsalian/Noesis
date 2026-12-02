"""Review fixes for login/share/logout: 2xx handling, response validation, logout revocation."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import httpx
import pytest

from noesis_lineage import __version__
from noesis_lineage.share import auth
from test_share import (
    APPROVED,
    BASE,
    GOLDEN,
    REPORT_ID,
    SLUG,
    TOKEN,
    Server,
    device_handler,
    err,
    invoke,
    use_transport,
)


def no_sleep(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("time.sleep", lambda _s: None)


# -- 2xx and request bodies ------------------------------------------------------------------
def test_device_start_sends_client_info_and_accepts_201(monkeypatch: pytest.MonkeyPatch) -> None:
    handler, seen = device_handler([APPROVED])
    use_transport(monkeypatch, handler)
    no_sleep(monkeypatch)
    result = invoke("login")
    assert result.exit_code == 0, result.output
    assert json.loads(seen[0].content) == {
        "clientName": "noesis-lineage",
        "clientVersion": __version__,
    }


def test_share_accepts_any_2xx(monkeypatch: pytest.MonkeyPatch, logged_in: None) -> None:
    class Ok200(Server):
        def __call__(self, request: httpx.Request) -> httpx.Response:
            resp = super().__call__(request)
            return httpx.Response(200 if resp.status_code == 201 else 204, content=resp.content)

    use_transport(monkeypatch, Ok200(complete=httpx.Response(204)))
    result = invoke("share", "-i", str(GOLDEN), "--yes")
    assert result.exit_code == 0, result.output


# -- device-code states ----------------------------------------------------------------------
def test_access_denied_exits_cleanly(monkeypatch: pytest.MonkeyPatch, isolated: Path) -> None:
    handler, _ = device_handler([err("authorization_pending"), err("access_denied", 403)])
    use_transport(monkeypatch, handler)
    no_sleep(monkeypatch)
    result = invoke("login")
    assert result.exit_code == 1
    assert "denied" in result.output
    assert "Traceback" not in result.output
    assert not isolated.exists()


def test_rate_limited_keeps_backing_off(monkeypatch: pytest.MonkeyPatch) -> None:
    handler, _ = device_handler([err("rate_limited", 429), err("rate_limited", 429), APPROVED])
    use_transport(monkeypatch, handler)
    sleeps: list[float] = []
    with auth.make_client() as http:
        token, _, _account = auth.device_login(
            http, BASE, announce=lambda *_: None, sleep=sleeps.append
        )
    assert token == TOKEN
    assert sleeps == [5.0, 10.0, 15.0]


@pytest.mark.parametrize(
    ("start", "needle"),
    [
        ({"userCode": "abcd2345"}, "login code"),  # lower case is not in the alphabet
        ({"userCode": "ABCD0O1I"}, "login code"),  # ambiguous symbols are excluded
        ({"userCode": "ABC"}, "login code"),
        ({"verificationUri": "https://evil.example.test/cli/device"}, "different host"),
        ({"verificationUri": BASE + ".evil.test/cli/device"}, "different host"),
    ],
)
def test_device_start_response_is_validated(
    monkeypatch: pytest.MonkeyPatch, start: dict[str, Any], needle: str
) -> None:
    body = {
        "deviceCode": "dc",
        "userCode": "ABCD2345",
        "verificationUri": f"{BASE}/cli/device",
        "expiresIn": 600,
        "interval": 5,
        **start,
    }
    use_transport(monkeypatch, lambda _r: httpx.Response(201, json=body))
    result = invoke("login")
    assert result.exit_code == 1
    assert needle in result.output


def test_control_characters_are_stripped() -> None:
    assert auth.clean("a\x1b[31mred\x07\n b") == "a[31mred b"


# -- logout ----------------------------------------------------------------------------------
@pytest.mark.usefixtures("logged_in")
@pytest.mark.parametrize(
    ("status", "needle"), [(204, "revoked on the server"), (401, "already revoked")]
)
def test_logout_revokes_then_deletes(
    monkeypatch: pytest.MonkeyPatch, isolated: Path, status: int, needle: str
) -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(status)

    use_transport(monkeypatch, handler)
    result = invoke("logout")
    assert result.exit_code == 0, result.output
    assert needle in result.output
    assert (seen[0].method, seen[0].url.path) == ("DELETE", "/api/v1/cli/tokens/current")
    assert seen[0].headers["authorization"] == f"Bearer {TOKEN}"
    assert TOKEN not in result.output
    assert not isolated.exists()


@pytest.mark.usefixtures("logged_in")
def test_logout_still_deletes_the_file_when_the_network_fails(
    monkeypatch: pytest.MonkeyPatch, isolated: Path
) -> None:
    def boom(_request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("detail")

    use_transport(monkeypatch, boom)
    result = invoke("logout")
    assert result.exit_code == 0
    assert "warning" in result.output
    assert "local credentials deleted" in result.output
    assert not isolated.exists()


def test_logout_without_login(monkeypatch: pytest.MonkeyPatch) -> None:
    use_transport(monkeypatch, lambda _r: httpx.Response(500))
    assert "No stored login" in invoke("logout").output


# -- stored token is bound to its server ---------------------------------------------------
def test_stored_token_is_only_used_for_its_own_server(
    monkeypatch: pytest.MonkeyPatch, isolated: Path
) -> None:
    auth.save_credentials(TOKEN, "2099-01-01T00:00:00+00:00", BASE)
    server = Server()
    use_transport(monkeypatch, server)
    monkeypatch.setenv("NOESIS_API_URL", "https://other.example.test")
    result = invoke("share", "-i", str(GOLDEN), "--yes")
    assert result.exit_code == 1
    assert "belongs to" in result.output
    assert server.requests == []
    # an explicit NOESIS_TOKEN is the user's own choice and is allowed
    monkeypatch.setenv("NOESIS_TOKEN", "nlc_explicit0000")
    ok = invoke("share", "-i", str(GOLDEN), "--yes")
    assert ok.exit_code == 0, ok.output
    assert "other.example.test" in ok.output  # destination is shown


@pytest.mark.usefixtures("logged_in")
def test_confirmation_shows_the_destination_host(monkeypatch: pytest.MonkeyPatch) -> None:
    use_transport(monkeypatch, Server())
    result = invoke("share", "-i", str(GOLDEN), "--yes")
    assert "to:         api.example.test" in result.output


# -- create response validation ---------------------------------------------------------------
def create_with(**override: str) -> httpx.Response:
    body = {
        "id": REPORT_ID,
        "slug": SLUG,
        "uploadUrl": "https://storage.example.test/object/upload/sign/b/p.json",
        "uploadToken": "t",
        "expiresAt": "2099-01-01T00:00:00+00:00",
        **override,
    }
    return httpx.Response(201, json=body)


@pytest.mark.usefixtures("logged_in")
@pytest.mark.parametrize(
    ("override", "needle"),
    [
        ({"uploadUrl": "http://storage.example.test/x"}, "unsafe upload URL"),
        ({"uploadUrl": "ftp://storage.example.test/x"}, "unsafe upload URL"),
        ({"uploadUrl": "file:///etc/passwd"}, "unsafe upload URL"),
        ({"id": "../../etc"}, "invalid report id"),
        ({"slug": "short"}, "invalid report id"),
        ({"slug": "A" * 21 + "/"}, "invalid report id"),
    ],
)
def test_create_response_is_validated_before_uploading(
    monkeypatch: pytest.MonkeyPatch, override: dict[str, str], needle: str
) -> None:
    server = Server(create=create_with(**override))
    use_transport(monkeypatch, server)
    result = invoke("share", "-i", str(GOLDEN), "--yes")
    assert result.exit_code == 1
    assert needle in result.output
    assert len(server.requests) == 1  # no PUT, no complete


def test_http_upload_url_is_allowed_only_for_a_localhost_api() -> None:
    assert auth.is_safe_url("http://localhost:54321/x", "http://localhost:3000")
    assert not auth.is_safe_url("http://localhost:54321/x", "https://api.example.test")
    assert not auth.is_safe_url("http://evil.test/x", "http://localhost:3000")


def test_visibility_is_validated_by_the_cli() -> None:
    result = invoke("share", "-i", str(GOLDEN), "--yes", "--visibility", "everyone")
    assert result.exit_code == 2


# -- follow-ups: logout without a trusted address, masked account ---------------------------------
def test_logout_never_sends_the_token_to_the_current_api_url(
    monkeypatch: pytest.MonkeyPatch, isolated: Path
) -> None:
    seen: list[httpx.Request] = []
    use_transport(monkeypatch, lambda r: (seen.append(r), httpx.Response(204))[1])
    for stored_base in ("", "http://evil.example.test"):
        auth.save_credentials(TOKEN, "2099-01-01T00:00:00+00:00", stored_base)
        result = invoke("logout")
        assert result.exit_code == 0, result.output
        assert "/cli/tokens" in result.output
        assert TOKEN not in result.output
        assert not isolated.exists()
    assert seen == []


def test_masked_account_is_validated() -> None:
    assert auth.masked_account("r***@g***.com") == "r***@g***.com"
    assert auth.masked_account("r***@g***.com\x1b[31m") is None
    assert auth.masked_account("<script>@x") is None
    assert auth.masked_account("a@b\nc") is None
    assert auth.masked_account(None) is None


def test_login_shows_and_stores_the_masked_account_and_share_prints_it(
    monkeypatch: pytest.MonkeyPatch, isolated: Path
) -> None:
    approved = httpx.Response(
        200,
        json={
            "token": TOKEN,
            "expiresAt": "2099-01-01T00:00:00+00:00",
            "accountEmail": "r***@g***.com",
        },
    )
    handler, _ = device_handler([approved])
    use_transport(monkeypatch, handler)
    no_sleep(monkeypatch)
    result = invoke("login")
    assert result.exit_code == 0, result.output
    assert "Logged in as r***@g***.com" in result.output
    assert json.loads(isolated.read_text(encoding="utf-8"))["accountEmail"] == "r***@g***.com"
    use_transport(monkeypatch, Server())
    shared = invoke("share", "-i", str(GOLDEN), "--yes")
    assert "account:    r***@g***.com, token nlc_" in shared.output
    monkeypatch.setenv("NOESIS_TOKEN", "nlc_explicit0000")
    env_shared = invoke("share", "-i", str(GOLDEN), "--yes")
    assert "r***@g***.com" not in env_shared.output


def test_a_hostile_account_value_is_dropped(
    monkeypatch: pytest.MonkeyPatch, isolated: Path
) -> None:
    bad = httpx.Response(
        200,
        json={"token": TOKEN, "expiresAt": "2099-01-01T00:00:00+00:00", "accountEmail": "x\x1b[2J"},
    )
    handler, _ = device_handler([bad])
    use_transport(monkeypatch, handler)
    no_sleep(monkeypatch)
    result = invoke("login")
    assert "Logged in as" not in result.output
    assert "accountEmail" not in json.loads(isolated.read_text(encoding="utf-8"))
