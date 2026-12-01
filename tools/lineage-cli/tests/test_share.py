"""login / share / logout with httpx.MockTransport (no real network)."""

from __future__ import annotations

import hashlib
import json
import os
import stat
import sys
from collections.abc import Callable
from pathlib import Path
from typing import Any

import httpx
import pytest
from typer.testing import CliRunner

from conftest import FIXTURES
from noesis_lineage.cli import app
from noesis_lineage.share import auth, client, commands

TOKEN = "nlc_" + "A1b2C3d4" * 4
BASE = "https://api.example.test"
GOLDEN = FIXTURES / "expected" / "lineage.json"
SLUG = "A" * 22
REPORT_ID = "11111111-1111-4111-8111-111111111111"


@pytest.fixture(autouse=True)
def isolated(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Path:
    cred = tmp_path / "cfg" / "credentials.json"
    monkeypatch.setattr(auth, "credentials_path", lambda: cred)
    monkeypatch.setenv("NOESIS_API_URL", BASE)
    monkeypatch.delenv("NOESIS_TOKEN", raising=False)
    return cred


def use_transport(
    monkeypatch: pytest.MonkeyPatch, handler: Callable[[httpx.Request], httpx.Response]
) -> None:
    monkeypatch.setattr(
        auth,
        "make_client",
        lambda timeout=30.0: httpx.Client(transport=httpx.MockTransport(handler), timeout=timeout),
    )


def err(code: str, status: int = 400) -> httpx.Response:
    return httpx.Response(status, json={"error": {"code": code, "message": "m", "requestId": "r"}})


def invoke(*args: str, input_text: str | None = None) -> Any:
    return CliRunner().invoke(app, list(args), input=input_text)


# -- login ---------------------------------------------------------------------------------
def device_handler(
    states: list[httpx.Response],
) -> tuple[Callable[[httpx.Request], httpx.Response], list[httpx.Request]]:
    seen: list[httpx.Request] = []
    queue = list(states)

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if request.url.path == "/api/v1/cli/device":
            return httpx.Response(
                200,
                json={
                    "deviceCode": "dc",
                    "userCode": "ABCD2345",
                    "verificationUri": f"{BASE}/cli/device",
                    "expiresIn": 600,
                    "interval": 5,
                },
            )
        assert request.url.path == "/api/v1/cli/device/token"
        assert json.loads(request.content) == {"deviceCode": "dc"}
        return queue.pop(0)

    return handler, seen


APPROVED = httpx.Response(200, json={"token": TOKEN, "expiresAt": "2099-01-01T00:00:00+00:00"})


def test_login_polls_through_pending_then_stores_token(
    monkeypatch: pytest.MonkeyPatch, isolated: Path
) -> None:
    handler, seen = device_handler(
        [err("authorization_pending"), err("authorization_pending"), APPROVED]
    )
    sleeps: list[float] = []
    use_transport(monkeypatch, handler)
    with auth.make_client() as http:
        token, expires = auth.device_login(
            http, BASE, announce=lambda *_: None, sleep=sleeps.append
        )
    assert token == TOKEN
    assert sleeps == [5.0, 5.0, 5.0]
    assert len(seen) == 4
    assert expires.startswith("2099")


def test_login_command_writes_0600_file_and_hides_token(
    monkeypatch: pytest.MonkeyPatch, isolated: Path
) -> None:
    handler, _ = device_handler([APPROVED])
    use_transport(monkeypatch, handler)
    monkeypatch.setattr("time.sleep", lambda _s: None)
    result = invoke("login")
    assert result.exit_code == 0, result.output
    assert TOKEN not in result.output
    assert "nlc_A1b2" in result.output
    assert "ABCD2345" in result.output
    saved = json.loads(isolated.read_text(encoding="utf-8"))
    assert saved["token"] == TOKEN
    if sys.platform != "win32":
        assert stat.S_IMODE(os.stat(isolated).st_mode) == 0o600


def test_login_expired_and_error_states(monkeypatch: pytest.MonkeyPatch) -> None:
    for states, needle in [
        ([err("expired_token")], "expired"),
        ([err("rate_limited", 429), err("expired_token")], "expired"),
        ([err("internal", 500)], "HTTP 500"),
    ]:
        handler, _ = device_handler(states)
        use_transport(monkeypatch, handler)
        with auth.make_client() as http, pytest.raises(auth.ShareError, match=needle):
            auth.device_login(http, BASE, announce=lambda *_: None, sleep=lambda _s: None)


def test_login_gives_up_at_the_deadline(monkeypatch: pytest.MonkeyPatch) -> None:
    handler, _ = device_handler([err("authorization_pending")] * 3)
    use_transport(monkeypatch, handler)
    clock = iter([0.0, 0.0, 301.0, 601.0, 700.0])
    with auth.make_client() as http, pytest.raises(auth.ShareError, match="expired"):
        auth.device_login(
            http,
            BASE,
            announce=lambda *_: None,
            sleep=lambda _s: None,
            monotonic=lambda: next(clock),
        )


def test_network_failure_is_mapped(monkeypatch: pytest.MonkeyPatch) -> None:
    def boom(_request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("secret detail")

    use_transport(monkeypatch, boom)
    result = invoke("login")
    assert result.exit_code == 1
    assert "Could not reach the server" in result.output
    assert "secret detail" not in result.output


# -- credentials ----------------------------------------------------------------------------
def test_env_token_overrides_file_and_expired_file_is_refused(
    monkeypatch: pytest.MonkeyPatch, isolated: Path
) -> None:
    auth.save_credentials(TOKEN, "2000-01-01T00:00:00+00:00", BASE)
    with pytest.raises(auth.ShareError, match="expired"):
        auth.load_credentials()
    monkeypatch.setenv("NOESIS_TOKEN", "nlc_fromenv0000")
    creds = auth.load_credentials()
    assert (creds.token, creds.source) == ("nlc_fromenv0000", "env")


def test_not_logged_in_and_logout(isolated: Path) -> None:
    with pytest.raises(auth.ShareError, match="Not logged in"):
        auth.load_credentials()
    auth.save_credentials(TOKEN, "2099-01-01T00:00:00+00:00", BASE)
    assert isolated.exists()
    assert "Logged out" in invoke("logout").output
    assert not isolated.exists()
    assert "No stored login" in invoke("logout").output


def test_api_url_rules(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("NOESIS_API_URL", "http://evil.example.test")
    with pytest.raises(auth.ShareError):
        auth.api_base_url()
    monkeypatch.setenv("NOESIS_API_URL", "http://localhost:3000/")
    assert auth.api_base_url() == "http://localhost:3000"
    monkeypatch.delenv("NOESIS_API_URL")
    assert auth.api_base_url() == "https://noesis-web-six.vercel.app"


# -- share ----------------------------------------------------------------------------------
class Server:
    def __init__(
        self, *, complete: httpx.Response | None = None, create: httpx.Response | None = None
    ) -> None:
        self.requests: list[httpx.Request] = []
        self.complete = complete
        self.create = create

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        path = request.url.path
        if path == "/api/v1/lineage/reports":
            return self.create or httpx.Response(
                201,
                json={
                    "id": REPORT_ID,
                    "slug": SLUG,
                    "uploadUrl": "https://storage.example.test/object/upload/sign/noesis-lineage/p.json",
                    "uploadToken": "up-token",
                    "expiresAt": "2099-01-01T00:00:00+00:00",
                },
            )
        if request.method == "PUT":
            return httpx.Response(200, json={"Key": "k"})
        assert path == f"/api/v1/lineage/reports/{REPORT_ID}/complete"
        return self.complete or httpx.Response(200, json={"ok": True})


@pytest.fixture
def logged_in(isolated: Path) -> None:
    auth.save_credentials(TOKEN, "2099-01-01T00:00:00+00:00", BASE)


@pytest.mark.usefixtures("logged_in")
def test_share_flow_sends_exact_bytes_and_prints_url(monkeypatch: pytest.MonkeyPatch) -> None:
    server = Server()
    use_transport(monkeypatch, server)
    result = invoke(
        "share", "-i", str(GOLDEN), "--title", " My map ", "--visibility", "unlisted", "--yes"
    )
    assert result.exit_code == 0, result.output
    assert result.stdout.strip() == f"{BASE}/lineage/s/{SLUG}"
    assert TOKEN not in result.output

    create, put, complete = server.requests
    data = GOLDEN.read_bytes()
    body = json.loads(create.content)
    assert body == {
        "title": "My map",
        "visibility": "unlisted",
        "sizeBytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
        "schemaVersion": 1,
        "objectCount": len(json.loads(data)["nodes"]),
    }
    assert create.headers["authorization"] == f"Bearer {TOKEN}"
    assert put.method == "PUT"
    assert put.content == data
    assert put.headers["content-type"] == "application/json"
    assert put.url.params["token"] == "up-token"
    assert "authorization" not in put.headers  # the Noesis token never goes to Storage
    assert complete.headers["authorization"] == f"Bearer {TOKEN}"


@pytest.mark.usefixtures("logged_in")
def test_share_refuses_without_yes_when_not_interactive(monkeypatch: pytest.MonkeyPatch) -> None:
    server = Server()
    use_transport(monkeypatch, server)
    result = invoke("share", "-i", str(GOLDEN))
    assert result.exit_code == 1
    assert "--yes" in result.output
    assert server.requests == []
    # summary was shown before refusing
    assert "visibility: private" in result.output
    assert "objects:" in result.output


@pytest.mark.usefixtures("logged_in")
def test_share_interactive_confirmation(monkeypatch: pytest.MonkeyPatch) -> None:
    server = Server()
    use_transport(monkeypatch, server)
    monkeypatch.setattr(commands, "interactive", lambda: True)
    declined = invoke("share", "-i", str(GOLDEN), input_text="n\n")
    assert declined.exit_code == 1
    assert server.requests == []
    accepted = invoke("share", "-i", str(GOLDEN), input_text="y\n")
    assert accepted.exit_code == 0
    assert len(server.requests) == 3


@pytest.mark.usefixtures("logged_in")
def test_share_rejects_bad_input_before_any_request(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    server = Server()
    use_transport(monkeypatch, server)
    bad = tmp_path / "bad.json"
    bad.write_text('{"nope": 1}', encoding="utf-8")
    assert invoke("share", "-i", str(bad), "--yes").exit_code == 1
    assert invoke("share", "-i", str(GOLDEN), "--yes", "--visibility", "everyone").exit_code == 1
    assert invoke("share", "-i", str(GOLDEN), "--yes", "--title", " ").exit_code == 1
    assert invoke("share", "-i", str(tmp_path / "missing.json"), "--yes").exit_code == 1
    assert server.requests == []


def test_share_requires_login(monkeypatch: pytest.MonkeyPatch) -> None:
    server = Server()
    use_transport(monkeypatch, server)
    result = invoke("share", "-i", str(GOLDEN), "--yes")
    assert result.exit_code == 1
    assert "login" in result.output
    assert server.requests == []


@pytest.mark.usefixtures("logged_in")
@pytest.mark.parametrize(
    ("create", "needle"),
    [
        (err("unauthenticated", 401), "login"),
        (err("payload_too_large", 413), "20 MiB"),
        (err("report_limit", 429), "limit"),
        (err("rate_limited", 429), "Too many"),
        (err("invalid_graph", 422), "invalid lineage graph"),
        (httpx.Response(502, text="<html>secret body</html>"), "HTTP 502"),
    ],
)
def test_create_errors_are_mapped(
    monkeypatch: pytest.MonkeyPatch, create: httpx.Response, needle: str
) -> None:
    use_transport(monkeypatch, Server(create=create))
    result = invoke("share", "-i", str(GOLDEN), "--yes")
    assert result.exit_code == 1
    assert needle in result.output
    assert "secret body" not in result.output
    assert TOKEN not in result.output


@pytest.mark.usefixtures("logged_in")
def test_complete_rejection_and_upload_failure(monkeypatch: pytest.MonkeyPatch) -> None:
    use_transport(monkeypatch, Server(complete=err("invalid_graph", 422)))
    result = invoke("share", "-i", str(GOLDEN), "--yes")
    assert result.exit_code == 1
    assert "invalid lineage graph" in result.output

    class FailingPut(Server):
        def __call__(self, request: httpx.Request) -> httpx.Response:
            if request.method == "PUT":
                return httpx.Response(403, text="nope")
            return super().__call__(request)

    use_transport(monkeypatch, FailingPut())
    again = invoke("share", "-i", str(GOLDEN), "--yes")
    assert again.exit_code == 1
    assert "upload was rejected (HTTP 403)" in again.output


def test_signed_upload_url_keeps_existing_token() -> None:
    assert client._signed_upload_url("https://s/x?token=abc", "other") == "https://s/x?token=abc"
    assert client._signed_upload_url("https://s/x", "t t") == "https://s/x?token=t+t"
