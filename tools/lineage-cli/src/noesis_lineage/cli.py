"""noesis-lineage command line. ``scan`` reads a catalog locally and writes ``lineage.json``.

Nothing here talks to the network (the database connection happens inside the ODBC driver);
``share`` and ``login`` live in a separate module that this one never imports.
"""

from __future__ import annotations

import os
from enum import StrEnum
from pathlib import Path
from typing import Annotated

import typer

from noesis_lineage import __version__
from noesis_lineage.catalog.mssql import ConnectionSettings, MssqlCatalogSource
from noesis_lineage.catalog.postgres import PgConnectionSettings, PostgresCatalogSource
from noesis_lineage.catalog.source import CatalogError, CatalogSource
from noesis_lineage.graph import GraphOptions
from noesis_lineage.scan import ScanSettings, run_scan, write_graph
from noesis_lineage.validate import GraphValidationError

app = typer.Typer(
    name="noesis-lineage",
    help=(
        "Map SQL Server and PostgreSQL tables, views and stored procedures. "
        "Runs locally; uploads nothing unless you run `share`."
    ),
    no_args_is_help=True,
    add_completion=False,
)


class Visibility(StrEnum):
    private = "private"
    unlisted = "unlisted"
    public = "public"


class AuthMode(StrEnum):
    sql = "sql"
    windows = "windows"
    entra = "entra"


class DialectMode(StrEnum):
    tsql = "tsql"
    postgres = "postgres"


class ImpactDirection(StrEnum):
    down = "down"
    up = "up"
    both = "both"


def _version(value: bool) -> None:
    if value:
        typer.echo(f"noesis-lineage {__version__}")
        raise typer.Exit()


@app.callback()
def main(
    version: Annotated[
        bool,
        typer.Option("--version", callback=_version, is_eager=True, help="Show the version."),
    ] = False,
) -> None:
    """Lineage by Noesis."""


def make_source(settings: ConnectionSettings) -> CatalogSource:
    """Factory seam: tests replace this with a snapshot source."""
    return MssqlCatalogSource(settings)


def make_pg_source(settings: PgConnectionSettings) -> CatalogSource:
    """Factory seam: tests can replace this with a snapshot source."""
    return PostgresCatalogSource(settings)


@app.command()
def scan(
    server: Annotated[str, typer.Option("--server", help="Database host/server[,port].")],
    database: Annotated[str, typer.Option("--database", help="Database to scan.")],
    dialect: Annotated[
        DialectMode,
        typer.Option("--dialect", help="SQL dialect: tsql or postgres."),
    ] = DialectMode.tsql,
    port: Annotated[
        int,
        typer.Option("--port", help="PostgreSQL port (when --dialect postgres)."),
    ] = 5432,
    sslmode: Annotated[
        str,
        typer.Option("--sslmode", help="PostgreSQL SSL mode: disable, prefer, or require."),
    ] = "prefer",
    auth: Annotated[AuthMode, typer.Option("--auth", help="sql, windows or entra.")] = AuthMode.sql,
    user: Annotated[
        str | None,
        typer.Option("--user", envvar="NOESIS_MSSQL_USER", help="Login user."),
    ] = None,
    schema: Annotated[
        list[str] | None, typer.Option("--schema", help="Only parse this schema (repeatable).")
    ] = None,
    include_sql: Annotated[
        bool, typer.Option("--include-sql", help="Store each module's SQL text in the output.")
    ] = False,
    include_names: Annotated[
        bool, typer.Option("--include-names", help="Store the server and database names.")
    ] = False,
    row_counts: Annotated[bool, typer.Option("--row-counts", help="Add table row counts.")] = False,
    timeout: Annotated[int, typer.Option("--timeout", min=1, help="Per-statement seconds.")] = 30,
    max_objects: Annotated[
        int, typer.Option("--max-objects", min=1, help="Abort above this many objects.")
    ] = 50_000,
    trust_server_certificate: Annotated[
        bool,
        typer.Option(
            "--trust-server-certificate",
            help="Accept a self-signed server certificate (local development servers).",
        ),
    ] = False,
    dump_catalog: Annotated[
        Path | None,
        typer.Option("--dump-catalog", help="Also write the raw catalog snapshot to this folder."),
    ] = None,
    output: Annotated[Path, typer.Option("-o", "--output", help="Output file.")] = Path(
        "lineage.json"
    ),
) -> None:
    """Scan a SQL Server or PostgreSQL database (read-only) and write lineage.json."""
    if dialect is DialectMode.postgres:
        pg_user = user or os.environ.get("NOESIS_PG_USER")
        if not pg_user:
            typer.echo(
                "error: --user (or NOESIS_PG_USER) is required for --dialect postgres",
                err=True,
            )
            raise typer.Exit(2)
        pg_password = os.environ.get("NOESIS_PG_PASSWORD")
        if pg_password is None:
            pg_password = typer.prompt("Password", hide_input=True)
        source: CatalogSource = make_pg_source(
            PgConnectionSettings(
                host=server,
                port=port,
                database=database,
                user=pg_user,
                password=pg_password,
                timeout=timeout,
                sslmode=sslmode,
            )
        )
    else:
        password: str | None = None
        if auth is AuthMode.sql:
            if not user:
                typer.echo(
                    "error: --user (or NOESIS_MSSQL_USER) is required for --auth sql",
                    err=True,
                )
                raise typer.Exit(2)
            password = os.environ.get("NOESIS_MSSQL_PASSWORD")
            if password is None:
                password = typer.prompt("Password", hide_input=True)
        settings = ConnectionSettings(
            server=server,
            database=database,
            auth=auth.value,
            user=user,
            password=password,
            timeout=timeout,
            trust_server_certificate=trust_server_certificate,
        )
        source = make_source(settings)
    scan_settings = ScanSettings(
        graph=GraphOptions(
            schemas=tuple(schema or ()),
            include_sql=include_sql,
            include_names=include_names,
            row_counts=row_counts,
            server_name=server,
            dialect=dialect.value,
        ),
        max_objects=max_objects,
        dump_catalog=dump_catalog,
    )
    try:
        result = run_scan(source, scan_settings)
    except CatalogError as exc:
        typer.echo(f"error: {exc}", err=True)
        raise typer.Exit(1) from None
    except GraphValidationError as exc:
        typer.echo("error: the generated graph failed validation; nothing was written:", err=True)
        for line in exc.errors[:10]:
            typer.echo(f"  {line}", err=True)
        raise typer.Exit(2) from None

    write_graph(result, output)
    summary = result.graph["meta"]["parseSummary"]
    counts = result.graph["meta"]["objectCounts"]
    typer.echo(
        f"Wrote {output}: {len(result.graph['nodes'])} nodes, {len(result.graph['edges'])} edges, "
        f"{len(result.graph['rules'])} rules "
        f"({counts['tables']} tables, {counts['views']} views, {counts['procedures']} procedures, "
        f"{counts['functions']} functions). "
        f"Parse: {summary['ok']} ok, {summary['partial']} partial, {summary['failed']} failed.",
        err=True,
    )
    for warning in result.warnings:
        typer.echo(f"warning: {warning}", err=True)
    if dump_catalog is not None:
        typer.echo(f"Wrote catalog snapshot to {dump_catalog} (contains module SQL).", err=True)
    typer.echo("Nothing was uploaded.", err=True)


@app.command()
def render(
    input_path: Annotated[
        Path, typer.Option("-i", "--input", help="lineage.json to render.")
    ] = Path("lineage.json"),
    output: Annotated[Path, typer.Option("-o", "--output", help="Output HTML file.")] = Path(
        "lineage.html"
    ),
) -> None:
    """Write a self-contained lineage.html (works offline, makes no network requests)."""
    from noesis_lineage.render import RenderError, render_file
    from noesis_lineage.validate import GraphValidationError as InvalidGraph

    try:
        render_file(input_path, output)
    except InvalidGraph as exc:
        typer.echo("error: the input is not a valid lineage graph:", err=True)
        for line in exc.errors[:10]:
            typer.echo(f"  {line}", err=True)
        raise typer.Exit(2) from None
    except RenderError as exc:
        typer.echo(f"error: {exc}", err=True)
        raise typer.Exit(1) from None
    typer.echo(
        f"Wrote {output}. Open it in a browser; nothing is loaded from the network.", err=True
    )


@app.command()
def impact(
    node: Annotated[str, typer.Argument(help="Table, view, or node id (e.g. dbo.orders).")],
    input_path: Annotated[
        Path, typer.Option("-i", "--input", help="lineage.json to inspect.")
    ] = Path("lineage.json"),
    column: Annotated[
        str | None, typer.Option("-c", "--column", help="Column name to trace impact from.")
    ] = None,
    direction: Annotated[
        ImpactDirection,
        typer.Option("-d", "--direction", help="Trace downstream, upstream, or both."),
    ] = ImpactDirection.down,
    max_depth: Annotated[
        int, typer.Option("--max-depth", min=1, max=100, help="Maximum traversal depth.")
    ] = 20,
    as_json: Annotated[bool, typer.Option("--json", help="Print impact analysis as JSON.")] = False,
) -> None:
    """Trace column-level or object-level blast radius offline over lineage.json."""
    import json

    from noesis_lineage.impact import impact_from_file

    try:
        result = impact_from_file(
            input_path,
            node,
            column=column,
            direction=direction.value,
            max_depth=max_depth,
        )
    except (OSError, ValueError, GraphValidationError) as exc:
        typer.echo(f"error: {exc}", err=True)
        raise typer.Exit(2) from None

    if as_json:
        typer.echo(json.dumps(result.to_dict(), indent=2))
        return

    target_desc = (
        f"{result.start_node}.{result.start_column}" if result.start_column else result.start_node
    )
    typer.echo(f"Impact ({result.direction}) from {target_desc}: {len(result.hops)} hop(s)")
    for hop in result.hops:
        src = f"{hop.from_node}.{hop.from_column}" if hop.from_column else hop.from_node
        dst = f"{hop.to_node}.{hop.to_column}" if hop.to_column else hop.to_node
        expr = f" [{hop.expression}]" if hop.expression else ""
        typer.echo(f"  [{hop.depth}] ({hop.kind}) {src} -> {dst}{expr}")


# `login`, `share` and `logout` import the network code lazily, inside the function bodies, so
# `scan` and `render` never load httpx (see tests/test_golden_and_cli.py).
@app.command()
def login() -> None:
    """Sign in to Noesis (device-code flow) so `share` can upload."""
    from noesis_lineage.share import commands

    commands.run(commands.login)


@app.command()
def logout() -> None:
    """Delete the stored Noesis token from this machine."""
    from noesis_lineage.share import commands

    commands.run(commands.logout)


@app.command()
def share(
    input_path: Annotated[
        Path, typer.Option("-i", "--input", help="lineage.json to upload.")
    ] = Path("lineage.json"),
    title: Annotated[
        str | None, typer.Option("--title", help="Report title (1-120 chars).")
    ] = None,
    visibility: Annotated[
        Visibility, typer.Option("--visibility", help="private, unlisted or public.")
    ] = Visibility.private,
    yes: Annotated[bool, typer.Option("--yes", help="Skip the confirmation prompt.")] = False,
) -> None:
    """Upload lineage.json to a Noesis report. This is the only command that uploads."""
    from noesis_lineage.share import commands

    commands.run(lambda: commands.share(input_path, title, visibility.value, yes))
