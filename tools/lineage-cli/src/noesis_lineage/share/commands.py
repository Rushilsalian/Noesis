"""login / share / logout command bodies (imported lazily by ``cli.py``)."""

from __future__ import annotations

import sys
from collections.abc import Callable
from pathlib import Path

import typer

from noesis_lineage.share import auth, client


def interactive() -> bool:
    """True when a person can answer the confirmation prompt (seam for tests)."""
    return sys.stdin.isatty()


def run(action: Callable[[], None]) -> None:
    try:
        action()
    except auth.ShareError as exc:
        typer.echo(f"error: {exc}", err=True)
        raise typer.Exit(1) from None


def login() -> None:
    base = auth.api_base_url()

    def announce(user_code: str, verification_uri: str) -> None:
        typer.echo(f"Open {verification_uri} and enter the code: {user_code}", err=True)
        typer.echo("Waiting for approval (the code expires in 10 minutes)...", err=True)

    with auth.make_client() as http:
        token, expires_at = auth.device_login(http, base, announce=announce)
    auth.save_credentials(token, expires_at, base)
    typer.echo(f"Logged in. Token {auth.token_prefix(token)}... stored, expires {expires_at}.")


def logout() -> None:
    removed = auth.delete_credentials()
    typer.echo("Logged out." if removed else "No stored login found.")


def share(path: Path, title: str | None, visibility: str, yes: bool) -> None:
    if visibility not in client.VISIBILITIES:
        raise auth.ShareError("--visibility must be private, unlisted or public.")
    prepared = client.prepare(path)
    final_title = (title if title is not None else prepared.default_title).strip()
    if not 1 <= len(final_title) <= 120:
        raise auth.ShareError("The title must be 1 to 120 characters.")
    creds = auth.load_credentials()
    base = auth.api_base_url()

    typer.echo("About to upload (includes procedure logic and filter rules):", err=True)
    typer.echo(f"  title:      {final_title}", err=True)
    typer.echo(f"  visibility: {visibility}", err=True)
    typer.echo(f"  objects:    {prepared.object_count}", err=True)
    typer.echo(f"  size:       {len(prepared.data)} bytes", err=True)
    typer.echo(
        f"  account:    token {auth.token_prefix(creds.token)}... ({creds.source})", err=True
    )
    if not yes:
        if not interactive():
            raise auth.ShareError("Refusing to upload without confirmation. Pass --yes.")
        if not typer.confirm("Upload this file?", default=False):
            raise auth.ShareError("Cancelled; nothing was uploaded.")

    with auth.make_client() as http:
        url = client.share_report(
            http, base, creds.token, prepared, title=final_title, visibility=visibility
        )
    typer.echo(url)
