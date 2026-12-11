"""Credentials storage and the device-code login flow. Never logs or prints the token."""

from __future__ import annotations

import contextlib
import json
import os
import re
import time
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

import httpx
import platformdirs

from noesis_lineage import __version__

DEFAULT_API_URL = "https://lineage.usenoesis.dev"
# CLI 0.1.x tokens were issued for app.usenoesis.dev; both hosts are one issuer.
NOESIS_ISSUER_HOSTS = frozenset({"app.usenoesis.dev", "lineage.usenoesis.dev"})
APP_NAME = "noesis-lineage"
REQUEST_TIMEOUT = 30.0
USER_CODE_RE = re.compile(r"^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$")
EMAIL_MASK_RE = re.compile(r"[A-Za-z0-9*._%+-]{1,64}@[A-Za-z0-9*.-]{1,100}")
SLUG_RE = re.compile(r"^[A-Za-z0-9]{22}$")
UUID_RE = re.compile(
    r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"
)
LOCAL_HOSTS = frozenset({"localhost", "127.0.0.1", "::1"})


class ShareError(Exception):
    """A user-facing failure; the message never contains a token."""


def clean(text: str, limit: int = 200) -> str:
    """Strip control characters (terminal escape injection) from server-provided text."""
    kept = "".join(ch for ch in text if unicodedata.category(ch)[0] != "C")
    return kept[:limit]


def api_base_url() -> str:
    base = os.environ.get("NOESIS_API_URL", DEFAULT_API_URL).strip().rstrip("/")
    parts = urlsplit(base)
    local = parts.hostname in LOCAL_HOSTS
    if parts.scheme != "https" and not (parts.scheme == "http" and local):
        raise ShareError("NOESIS_API_URL must be https (http is only allowed for localhost).")
    if not parts.hostname:
        raise ShareError("NOESIS_API_URL is not a valid URL.")
    return base


def _canonical_noesis_host(url: str) -> str | None:
    """The host if ``url`` is exactly https://<issuer host> (no port, path or userinfo)."""
    try:
        parts = urlsplit(url)
        port = parts.port
    except ValueError:
        return None
    if (
        parts.scheme != "https"
        or port is not None
        or "@" in parts.netloc
        or parts.path not in ("", "/")
        or parts.query
        or parts.fragment
        or parts.hostname not in NOESIS_ISSUER_HOSTS
        or parts.netloc != parts.hostname
    ):
        return None
    return parts.hostname


def same_issuer(stored_base: str, base: str) -> bool:
    """True when a token issued for ``stored_base`` may be used against ``base``.

    Identical URLs always match. Additionally the two hosted Noesis hosts (the pre-0.2 app host
    and the Lineage host) count as one issuer, so 0.1.x logins survive the upgrade. Exact
    hostnames only: no wildcards, no other ports, https only.
    """
    if stored_base == base:
        return True
    return (
        _canonical_noesis_host(stored_base) is not None and _canonical_noesis_host(base) is not None
    )


def host_of(base: str) -> str:
    return urlsplit(base).netloc


def is_safe_url(url: str, base: str) -> bool:
    """https, or http only when the API base itself is a localhost http URL."""
    parts = urlsplit(url)
    if not parts.hostname:
        return False
    if parts.scheme == "https":
        return True
    base_parts = urlsplit(base)
    return (
        parts.scheme == "http"
        and parts.hostname in LOCAL_HOSTS
        and base_parts.scheme == "http"
        and base_parts.hostname in LOCAL_HOSTS
    )


def credentials_path() -> Path:
    return Path(platformdirs.user_config_dir(APP_NAME, appauthor=False)) / "credentials.json"


def token_prefix(token: str) -> str:
    """Only ``nlc_xxxx`` is ever shown."""
    return token[:8]


def masked_account(value: object) -> str | None:
    """A masked e-mail such as ``r***@g***.com``; anything else is dropped."""
    if not isinstance(value, str):
        return None
    return clean(value) if EMAIL_MASK_RE.fullmatch(value) else None


def save_credentials(token: str, expires_at: str, api_url: str, account: str | None = None) -> Path:
    path = credentials_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    data = {"token": token, "expiresAt": expires_at, "apiUrl": api_url}
    if account:
        data["accountEmail"] = account
    payload = json.dumps(data)
    tmp = path.with_name(path.name + ".tmp")
    with contextlib.suppress(FileNotFoundError):
        tmp.unlink()
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        fh.write(payload)
    with contextlib.suppress(OSError):  # Windows keeps its profile ACL
        os.chmod(tmp, 0o600)
    os.replace(tmp, path)
    return path


def delete_credentials() -> bool:
    try:
        credentials_path().unlink()
    except FileNotFoundError:
        return False
    return True


@dataclass(frozen=True, slots=True)
class Credentials:
    token: str
    source: str  # "env" or "file"
    account: str | None = None  # masked e-mail; unknown for NOESIS_TOKEN


def load_stored_token() -> tuple[str, str] | None:
    """(token, apiUrl) from credentials.json, or None when absent or unreadable."""
    try:
        raw = json.loads(credentials_path().read_text(encoding="utf-8"))
        return str(raw["token"]), str(raw.get("apiUrl", ""))
    except (FileNotFoundError, KeyError, ValueError, TypeError):
        return None


def load_credentials(base: str, now: datetime | None = None) -> Credentials:
    """``NOESIS_TOKEN`` wins. A stored token is only used for the server it was issued by."""
    env = os.environ.get("NOESIS_TOKEN", "").strip()
    if env:
        return Credentials(env, "env")
    try:
        raw = json.loads(credentials_path().read_text(encoding="utf-8"))
        token = str(raw["token"])
        expires = datetime.fromisoformat(str(raw["expiresAt"]))
        stored_base = str(raw.get("apiUrl", "")).rstrip("/")
        account = masked_account(raw.get("accountEmail"))
    except (FileNotFoundError, KeyError, ValueError, TypeError):
        raise ShareError("Not logged in. Run `noesis-lineage login` first.") from None
    if not same_issuer(stored_base, base):
        raise ShareError(
            f"The stored login belongs to {clean(host_of(stored_base) or 'another server')}, "
            f"not {host_of(base)}. Run `noesis-lineage login` for this server, "
            "or set NOESIS_TOKEN explicitly."
        )
    if expires <= (now or datetime.now(UTC)):
        raise ShareError("Your login has expired. Run `noesis-lineage login` again.")
    return Credentials(token, "file", account)


def error_code(response: httpx.Response) -> str | None:
    try:
        body = response.json()
        code = body["error"]["code"]
    except (ValueError, KeyError, TypeError):
        return None
    return code if isinstance(code, str) else None


def map_api_error(response: httpx.Response) -> ShareError:
    """Turn an error response into a short message. Server text is never echoed."""
    code = error_code(response)
    messages = {
        "unauthenticated": "The server rejected your login. Run `noesis-lineage login` again.",
        "forbidden": "You are not allowed to do that.",
        "payload_too_large": "The file is larger than the 20 MiB limit.",
        "invalid_graph": "The server rejected the file as an invalid lineage graph.",
        "report_limit": "You have reached the limit on shared reports or hourly uploads.",
        "rate_limited": "Too many requests. Wait a bit and try again.",
        "validation_failed": "The server rejected the request as invalid.",
        "expired_token": "The login code expired. Run `noesis-lineage login` again.",
        "access_denied": "The login request was denied.",
        "not_found": "The server could not find that resource.",
    }
    if code in messages:
        return ShareError(messages[code])
    return ShareError(f"The server returned an error (HTTP {response.status_code}).")


def make_client(timeout: float = REQUEST_TIMEOUT) -> httpx.Client:
    """Factory seam: tests replace this with a client on ``httpx.MockTransport``."""
    return httpx.Client(timeout=timeout, follow_redirects=False)


def post(client: httpx.Client, url: str, **kwargs: Any) -> httpx.Response:
    try:
        return client.post(url, **kwargs)
    except httpx.HTTPError as exc:
        raise ShareError(f"Could not reach the server ({type(exc).__name__}).") from None


def device_login(
    client: httpx.Client,
    base: str,
    *,
    announce: Callable[[str, str], None],
    sleep: Callable[[float], None] | None = None,
    monotonic: Callable[[], float] | None = None,
) -> tuple[str, str, str | None]:
    """Run the device-code flow. Returns (token, expiresAt, masked account or None)."""
    sleep = sleep or time.sleep
    monotonic = monotonic or time.monotonic
    resp = post(
        client,
        f"{base}/api/v1/cli/device",
        json={"clientName": "noesis-lineage", "clientVersion": __version__},
    )
    if not resp.is_success:
        raise map_api_error(resp)
    try:
        start = resp.json()
        device_code = str(start["deviceCode"])
        user_code = str(start["userCode"])
        verification = str(start["verificationUri"])
        interval = float(start.get("interval", 5))
        expires_in = float(start.get("expiresIn", 600))
    except (ValueError, KeyError, TypeError, AttributeError):
        raise ShareError("The server sent an unexpected login response.") from None
    if not USER_CODE_RE.fullmatch(user_code):
        raise ShareError("The server sent an unexpected login code.")
    if not (verification == base or verification.startswith(base + "/")):
        raise ShareError("The server sent a verification URL on a different host; stopping.")
    interval = min(max(interval, 1.0), 30.0)
    announce(user_code, clean(verification))
    deadline = monotonic() + min(expires_in, 900.0)
    while monotonic() < deadline:
        sleep(interval)
        poll = post(client, f"{base}/api/v1/cli/device/token", json={"deviceCode": device_code})
        if poll.is_success:
            try:
                body = poll.json()
                token, expires_at = str(body["token"]), str(body["expiresAt"])
                account = masked_account(body.get("accountEmail"))
            except (ValueError, KeyError, TypeError):
                raise ShareError("The server sent an unexpected token response.") from None
            if not token.startswith("nlc_"):
                raise ShareError("The server sent an unexpected token response.")
            return token, expires_at, account
        code = error_code(poll)
        if code == "authorization_pending":
            continue
        if code == "rate_limited":
            interval = min(interval + 5, 60.0)
            continue
        if code == "access_denied":
            raise ShareError("The login request was denied in the browser. Nothing was stored.")
        if code == "expired_token":
            raise ShareError("The login code expired before it was approved. Try again.")
        raise map_api_error(poll)
    raise ShareError("The login code expired before it was approved. Try again.")


def revoke_current_token(client: httpx.Client, base: str, token: str) -> str:
    """DELETE the token server-side. Returns 'revoked', 'already' or raises ShareError."""
    try:
        resp = client.delete(
            f"{base}/api/v1/cli/tokens/current", headers={"Authorization": f"Bearer {token}"}
        )
    except httpx.HTTPError as exc:
        raise ShareError(f"Could not reach the server ({type(exc).__name__}).") from None
    if resp.status_code == 204 or resp.is_success:
        return "revoked"
    if resp.status_code == 401:
        return "already"
    raise map_api_error(resp)
