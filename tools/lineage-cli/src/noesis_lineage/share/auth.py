"""Credentials storage and the device-code login flow. Never logs or prints the token."""

from __future__ import annotations

import contextlib
import json
import os
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

import httpx
import platformdirs

DEFAULT_API_URL = "https://noesis-web-six.vercel.app"
APP_NAME = "noesis-lineage"
REQUEST_TIMEOUT = 30.0


class ShareError(Exception):
    """A user-facing failure; the message never contains a token."""


def api_base_url() -> str:
    base = os.environ.get("NOESIS_API_URL", DEFAULT_API_URL).strip().rstrip("/")
    parts = urlsplit(base)
    local = parts.hostname in {"localhost", "127.0.0.1", "::1"}
    if parts.scheme != "https" and not (parts.scheme == "http" and local):
        raise ShareError("NOESIS_API_URL must be https (http is only allowed for localhost).")
    if not parts.hostname:
        raise ShareError("NOESIS_API_URL is not a valid URL.")
    return base


def credentials_path() -> Path:
    return Path(platformdirs.user_config_dir(APP_NAME, appauthor=False)) / "credentials.json"


def token_prefix(token: str) -> str:
    """Only ``nlc_xxxx`` is ever shown."""
    return token[:8]


def save_credentials(token: str, expires_at: str, api_url: str) -> Path:
    path = credentials_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps({"token": token, "expiresAt": expires_at, "apiUrl": api_url})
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


def load_credentials(now: datetime | None = None) -> Credentials:
    env = os.environ.get("NOESIS_TOKEN", "").strip()
    if env:
        return Credentials(env, "env")
    path = credentials_path()
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        token = str(raw["token"])
        expires = datetime.fromisoformat(str(raw["expiresAt"]))
    except (FileNotFoundError, KeyError, ValueError, TypeError):
        raise ShareError("Not logged in. Run `noesis-lineage login` first.") from None
    if expires <= (now or datetime.now(UTC)):
        raise ShareError("Your login has expired. Run `noesis-lineage login` again.")
    return Credentials(token, "file")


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
    sleep: Callable[[float], None] = time.sleep,
    monotonic: Callable[[], float] = time.monotonic,
) -> tuple[str, str]:
    """Run the device-code flow. Returns (token, expiresAt)."""
    resp = post(client, f"{base}/api/v1/cli/device", json={})
    if resp.status_code != 200:
        raise map_api_error(resp)
    try:
        start = resp.json()
        device_code = str(start["deviceCode"])
        user_code = str(start["userCode"])
        verification = str(start["verificationUri"])
        interval = float(start.get("interval", 5))
        expires_in = float(start.get("expiresIn", 600))
    except (ValueError, KeyError, TypeError):
        raise ShareError("The server sent an unexpected login response.") from None
    announce(user_code, verification)
    deadline = monotonic() + expires_in
    while monotonic() < deadline:
        sleep(interval)
        poll = post(client, f"{base}/api/v1/cli/device/token", json={"deviceCode": device_code})
        if poll.status_code == 200:
            try:
                body = poll.json()
                token, expires_at = str(body["token"]), str(body["expiresAt"])
            except (ValueError, KeyError, TypeError):
                raise ShareError("The server sent an unexpected token response.") from None
            if not token.startswith("nlc_"):
                raise ShareError("The server sent an unexpected token response.")
            return token, expires_at
        code = error_code(poll)
        if code == "authorization_pending":
            continue
        if code == "rate_limited":
            interval += 5
            continue
        if code == "expired_token":
            raise ShareError("The login code expired before it was approved. Try again.")
        raise map_api_error(poll)
    raise ShareError("The login code expired before it was approved. Try again.")
