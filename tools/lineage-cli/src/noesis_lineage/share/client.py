"""Share a lineage.json: create report -> upload to signed URL -> complete."""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlencode, urlsplit, urlunsplit

import httpx

from noesis_lineage.share.auth import (
    SLUG_RE,
    UUID_RE,
    ShareError,
    is_safe_url,
    map_api_error,
    post,
)
from noesis_lineage.validate import GraphValidationError, validate_graph

MAX_BYTES = 20_971_520
VISIBILITIES = ("private", "unlisted", "public")
UPLOAD_TIMEOUT = 120.0


@dataclass(frozen=True, slots=True)
class Prepared:
    data: bytes
    sha256: str
    object_count: int
    default_title: str


def prepare(path: Path) -> Prepared:
    """Read the exact bytes that will be uploaded and validate them."""
    try:
        data = path.read_bytes()
    except OSError:
        raise ShareError(f"Could not read {path}.") from None
    if not data:
        raise ShareError("The file is empty.")
    if len(data) > MAX_BYTES:
        raise ShareError("The file is larger than the 20 MiB limit.")
    try:
        graph: dict[str, Any] = json.loads(data)
        validate_graph(graph)
    except (ValueError, GraphValidationError):
        raise ShareError("The file is not a valid lineage.json (run `scan` again).") from None
    title = str(graph.get("meta", {}).get("databaseName") or path.stem)
    return Prepared(data, hashlib.sha256(data).hexdigest(), len(graph["nodes"]), title[:120])


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _signed_upload_url(upload_url: str, upload_token: str) -> str:
    parts = urlsplit(upload_url)
    query = parse_qs(parts.query)
    if "token" not in query:
        query["token"] = [upload_token]
    return urlunsplit(parts._replace(query=urlencode(query, doseq=True)))


def share_report(
    client: httpx.Client,
    base: str,
    token: str,
    prepared: Prepared,
    *,
    title: str,
    visibility: str,
) -> str:
    """Run the three-step share flow and return the viewer URL."""
    body = {
        "title": title.strip(),
        "visibility": visibility,
        "sizeBytes": len(prepared.data),
        "sha256": prepared.sha256,
        "schemaVersion": 1,
        "objectCount": prepared.object_count,
    }
    created = post(client, f"{base}/api/v1/lineage/reports", json=body, headers=_auth(token))
    if not created.is_success:
        raise map_api_error(created)
    try:
        info = created.json()
        report_id = str(info["id"])
        slug = str(info["slug"])
        upload_url = str(info["uploadUrl"])
        upload_token = str(info["uploadToken"])
    except (ValueError, KeyError, TypeError, AttributeError):
        raise ShareError("The server sent an unexpected response to the create request.") from None
    if not UUID_RE.fullmatch(report_id) or not SLUG_RE.fullmatch(slug) or not upload_token:
        raise ShareError("The server sent an invalid report id or slug; nothing was uploaded.")
    if not is_safe_url(upload_url, base):
        raise ShareError("The server sent an unsafe upload URL; nothing was uploaded.")

    # Storage gets only its own signed token, never the Noesis API token.
    try:
        put = client.put(
            _signed_upload_url(upload_url, upload_token),
            content=prepared.data,
            headers={"Content-Type": "application/json", "x-upsert": "false"},
            timeout=UPLOAD_TIMEOUT,
        )
    except httpx.HTTPError as exc:
        raise ShareError(f"The upload failed ({type(exc).__name__}).") from None
    if not put.is_success:
        raise ShareError(f"The upload was rejected (HTTP {put.status_code}).")

    done = post(
        client, f"{base}/api/v1/lineage/reports/{report_id}/complete", json={}, headers=_auth(token)
    )
    if not done.is_success:
        raise map_api_error(done)
    return f"{base}/lineage/s/{slug}"
