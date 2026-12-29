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
from noesis_lineage.catalog.mysql import MysqlCatalogSource, MysqlConnectionSettings
from noesis_lineage.catalog.oracle import OracleCatalogSource, OracleConnectionSettings
from noesis_lineage.catalog.postgres import PgConnectionSettings, PostgresCatalogSource
from noesis_lineage.catalog.snowflake import SnowflakeCatalogSource, SnowflakeConnectionSettings
from noesis_lineage.catalog.source import CatalogError, CatalogSource, DriverMissingError
from noesis_lineage.graph import GraphOptions, GraphResult
from noesis_lineage.scan import ScanSettings, run_scan, write_graph
from noesis_lineage.validate import GraphValidationError

MAX_WARNINGS = 20

app = typer.Typer(
    name="noesis-lineage",
    help=(
        "Map SQL Server, PostgreSQL, MySQL, Oracle and Snowflake tables, views and stored "
        "procedures. "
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
    mysql = "mysql"  # also MariaDB
    oracle = "oracle"
    snowflake = "snowflake"


class FailOn(StrEnum):
    removed = "removed"
    removed_dependents = "removed-dependents"
    parse_regressions = "parse-regressions"
    any = "any"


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


def make_mysql_source(settings: MysqlConnectionSettings) -> CatalogSource:
    """Factory seam: tests replace this with a snapshot source."""
    return MysqlCatalogSource(settings)


def make_oracle_source(settings: OracleConnectionSettings) -> CatalogSource:
    """Factory seam: tests replace this with a snapshot source."""
    return OracleCatalogSource(settings)


def make_snowflake_source(settings: SnowflakeConnectionSettings) -> CatalogSource:
    """Factory seam: tests replace this with a snapshot source."""
    return SnowflakeCatalogSource(settings)


def _fail(message: str) -> typer.Exit:
    typer.echo(f"error: {message}", err=True)
    return typer.Exit(2)


def _credentials(prefix: str, user: str | None) -> tuple[str, str]:
    """User from --user or NOESIS_<prefix>_USER; password from env or a hidden prompt."""
    login = user or os.environ.get(f"NOESIS_{prefix}_USER")
    if not login:
        raise _fail(f"--user (or NOESIS_{prefix}_USER) is required")
    password = os.environ.get(f"NOESIS_{prefix}_PASSWORD")
    if password is None:
        password = typer.prompt("Password", hide_input=True)
    return login, password


def _snowflake_source(
    server: str | None,
    database: str,
    user: str | None,
    account: str | None,
    warehouse: str | None,
    role: str | None,
    timeout: int,
) -> CatalogSource:
    acct = account or os.environ.get("NOESIS_SNOWFLAKE_ACCOUNT") or server
    if not acct:
        raise _fail("--account (or NOESIS_SNOWFLAKE_ACCOUNT) is required for --dialect snowflake")
    wh = warehouse or os.environ.get("NOESIS_SNOWFLAKE_WAREHOUSE")
    rl = role or os.environ.get("NOESIS_SNOWFLAKE_ROLE")
    if not wh or not rl:
        raise _fail(
            "--warehouse and --role (or NOESIS_SNOWFLAKE_WAREHOUSE and NOESIS_SNOWFLAKE_ROLE) "
            "are required for --dialect snowflake"
        )
    login, password = _credentials("SNOWFLAKE", user)
    return make_snowflake_source(
        SnowflakeConnectionSettings(
            account=acct,
            database=database,
            user=login,
            password=password,
            warehouse=wh,
            role=rl,
            timeout=timeout,
        )
    )


NO_TRIGGERS_WARNING = (
    "triggers are read for SQL Server and PostgreSQL only; what the triggers of this database "
    "write is missing from the graph"
)


@app.command()
def scan(
    database: Annotated[
        str, typer.Option("--database", help="Database to scan (Oracle: the service name).")
    ],
    server: Annotated[
        str | None,
        typer.Option(
            "--server", help="Database host/server[,port]. Snowflake: the account (see --account)."
        ),
    ] = None,
    dialect: Annotated[
        DialectMode,
        typer.Option("--dialect", help="tsql, postgres, mysql (and MariaDB), oracle or snowflake."),
    ] = DialectMode.tsql,
    port: Annotated[
        int | None,
        typer.Option("--port", help="Port for postgres (5432), mysql (3306) or oracle (1521)."),
    ] = None,
    sslmode: Annotated[
        str,
        typer.Option(
            "--sslmode",
            help="PostgreSQL: disable, prefer or require. MySQL and Oracle: `disable` turns TLS "
            "off (it is on, and verified, otherwise).",
        ),
    ] = "prefer",
    account: Annotated[
        str | None,
        typer.Option(
            "--account", help="Snowflake account identifier (or NOESIS_SNOWFLAKE_ACCOUNT)."
        ),
    ] = None,
    warehouse: Annotated[
        str | None,
        typer.Option("--warehouse", help="Snowflake warehouse (or NOESIS_SNOWFLAKE_WAREHOUSE)."),
    ] = None,
    role: Annotated[
        str | None,
        typer.Option(
            "--role", help="Snowflake role with only USAGE/SELECT (or NOESIS_SNOWFLAKE_ROLE)."
        ),
    ] = None,
    auth: Annotated[AuthMode, typer.Option("--auth", help="sql, windows or entra.")] = AuthMode.sql,
    user: Annotated[
        str | None,
        typer.Option(
            "--user", help="Login user (or NOESIS_<MSSQL|PG|MYSQL|ORACLE|SNOWFLAKE>_USER)."
        ),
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
    timeout: Annotated[int, typer.Option("--timeout", min=1, help="Per-statement seconds.")] = 120,
    max_objects: Annotated[
        int, typer.Option("--max-objects", min=1, help="Abort above this many objects.")
    ] = 200_000,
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
    """Scan a SQL Server, PostgreSQL, MySQL, Oracle or Snowflake database (read-only)."""
    if server is None and dialect is not DialectMode.snowflake:
        raise _fail("--server is required")
    host = server or ""
    source: CatalogSource
    if dialect is DialectMode.snowflake:
        source = _snowflake_source(server, database, user, account, warehouse, role, timeout)
    elif dialect is DialectMode.mysql:
        login, secret = _credentials("MYSQL", user)
        source = make_mysql_source(
            MysqlConnectionSettings(
                host=host,
                port=port or 3306,
                database=database,
                user=login,
                password=secret,
                timeout=timeout,
                tls=sslmode != "disable",
                trust_server_certificate=trust_server_certificate,
            )
        )
    elif dialect is DialectMode.oracle:
        login, secret = _credentials("ORACLE", user)
        source = make_oracle_source(
            OracleConnectionSettings(
                host=host,
                port=port or 1521,
                service=database,
                user=login,
                password=secret,
                timeout=timeout,
                tls=sslmode != "disable",
                trust_server_certificate=trust_server_certificate,
            )
        )
    elif dialect is DialectMode.postgres:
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
        source = make_pg_source(
            PgConnectionSettings(
                host=host,
                port=port or 5432,
                database=database,
                user=pg_user,
                password=pg_password,
                timeout=timeout,
                sslmode=sslmode,
            )
        )
    else:
        password: str | None = None
        user = user or os.environ.get("NOESIS_MSSQL_USER")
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
            server=host,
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
            server_name=server or account,
            dialect=dialect.value,
        ),
        max_objects=max_objects,
        dump_catalog=dump_catalog,
    )
    try:
        result = run_scan(source, scan_settings, report=lambda line: typer.echo(line, err=True))
    except DriverMissingError as exc:  # code `driver_missing`: install the extra
        typer.echo(f"error: {exc}", err=True)
        raise typer.Exit(2) from None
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
        f"{counts['functions']} functions"
        + (f", {counts['triggers']} triggers" if "triggers" in counts else "")
        + "). "
        f"Parse: {summary['ok']} ok, {summary['partial']} partial, {summary['failed']} failed.",
        err=True,
    )
    if dialect in {DialectMode.mysql, DialectMode.oracle}:
        result.warnings.insert(0, NO_TRIGGERS_WARNING)
    _print_warnings(result)
    if dump_catalog is not None:
        typer.echo(f"Wrote catalog snapshot to {dump_catalog} (contains module SQL).", err=True)
    typer.echo("Nothing was uploaded.", err=True)


class FilesDialect(StrEnum):
    tsql = "tsql"
    postgres = "postgres"
    mysql = "mysql"
    oracle = "oracle"
    snowflake = "snowflake"
    ansi = "ansi"  # sqlglot's default dialect


class DbtDialect(StrEnum):
    tsql = "tsql"
    postgres = "postgres"
    mysql = "mysql"
    oracle = "oracle"
    snowflake = "snowflake"


def _print_warnings(result: GraphResult) -> None:
    for warning in result.warnings[:MAX_WARNINGS]:
        typer.echo(f"warning: {warning}", err=True)
    if len(result.warnings) > MAX_WARNINGS:
        typer.echo(f"warning: and {len(result.warnings) - MAX_WARNINGS} more", err=True)


def _scan_failed(exc: Exception) -> typer.Exit:
    from noesis_lineage.catalog.source import CatalogError

    if isinstance(exc, GraphValidationError):
        typer.echo("error: the generated graph failed validation; nothing was written:", err=True)
        for line in exc.errors[:10]:
            typer.echo(f"  {line}", err=True)
        return typer.Exit(2)
    assert isinstance(exc, CatalogError)
    typer.echo(f"error: {exc}", err=True)
    return typer.Exit(1)


def _report_offline_scan(result: GraphResult, output: Path) -> None:
    write_graph(result, output)
    summary = result.graph["meta"]["parseSummary"]
    typer.echo(
        f"Wrote {output}: {len(result.graph['nodes'])} nodes, {len(result.graph['edges'])} edges, "
        f"{len(result.graph['rules'])} rules. Parse: {summary['ok']} ok, "
        f"{summary['partial']} partial, {summary['failed']} failed.",
        err=True,
    )
    _print_warnings(result)
    typer.echo("Nothing was uploaded.", err=True)


@app.command("scan-files")
def scan_files_command(
    folder: Annotated[Path, typer.Argument(help="Folder with .sql files (searched recursively).")],
    dialect: Annotated[
        FilesDialect, typer.Option("--dialect", help="SQL dialect of the files.")
    ] = FilesDialect.tsql,
    catalog: Annotated[
        Path | None,
        typer.Option("--catalog", help="Catalog snapshot JSON (v1 to v3) to load first."),
    ] = None,
    default_schema: Annotated[
        str | None,
        typer.Option("--default-schema", help="Schema for unqualified names (dbo or public)."),
    ] = None,
    include_sql: Annotated[
        bool, typer.Option("--include-sql", help="Store each module's SQL text in the output.")
    ] = False,
    output: Annotated[Path, typer.Option("-o", "--output", help="Output file.")] = Path(
        "lineage.json"
    ),
) -> None:
    """Build lineage.json from the .sql files in a folder. No database connection needed."""
    from noesis_lineage.catalog.source import CatalogError
    from noesis_lineage.scanfiles import scan_files

    try:
        result = scan_files(
            folder,
            dialect=dialect.value,
            default_schema=default_schema,
            catalog=catalog,
            include_sql=include_sql,
        )
    except (CatalogError, GraphValidationError) as exc:
        raise _scan_failed(exc) from None
    _report_offline_scan(result, output)


@app.command("scan-dbt")
def scan_dbt_command(
    project: Annotated[Path, typer.Argument(help="dbt project folder.")],
    manifest: Annotated[
        Path | None,
        typer.Option(
            "--manifest",
            help="manifest.json (default: <project>/target/manifest.json when it exists).",
        ),
    ] = None,
    dialect: Annotated[
        DbtDialect | None,
        typer.Option("--dialect", help="Override the dialect taken from the manifest adapter."),
    ] = None,
    output: Annotated[Path, typer.Option("-o", "--output", help="Output file.")] = Path(
        "lineage.json"
    ),
) -> None:
    """Build lineage.json from a dbt project (manifest.json, or ref()/source() text)."""
    from noesis_lineage.catalog.source import CatalogError
    from noesis_lineage.scandbt import scan_dbt

    try:
        result = scan_dbt(
            project,
            manifest=manifest,
            dialect=dialect.value if dialect is not None else None,
        )
    except (CatalogError, GraphValidationError) as exc:
        raise _scan_failed(exc) from None
    _report_offline_scan(result, output)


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
        via = f" via {' > '.join(hop.via)}" if hop.via else ""
        typer.echo(f"  [{hop.depth}] ({hop.kind}) {src} -> {dst}{expr}{via}")


@app.command()
def diff(
    a: Annotated[Path, typer.Argument(help="Base lineage.json (before).")],
    b: Annotated[Path, typer.Argument(help="Head lineage.json (after).")],
    as_json: Annotated[bool, typer.Option("--json", help="Print the diff as JSON.")] = False,
    fail_on: Annotated[
        list[FailOn] | None,
        typer.Option(
            "--fail-on",
            help="Exit 1 when this holds (repeatable): removed, removed-dependents, "
            "parse-regressions, any.",
        ),
    ] = None,
) -> None:
    """Compare two lineage graphs offline. Exit 0 = no failing change, 1 = --fail-on matched,
    2 = invalid input."""
    from noesis_lineage.analysis import AnalysisInputError, load_graph, to_json
    from noesis_lineage.diff import dialect_warning, diff_graphs, format_human, matched_conditions

    try:
        graph_a = load_graph(a)
        graph_b = load_graph(b)
    except AnalysisInputError as exc:
        typer.echo(f"error: {exc}", err=True)
        raise typer.Exit(2) from None
    warning = dialect_warning(graph_a, graph_b)
    if warning:
        typer.echo(warning, err=True)
    result = diff_graphs(graph_a, graph_b)
    typer.echo(to_json(result), nl=False) if as_json else typer.echo(format_human(result))
    matched = matched_conditions(result, graph_a, graph_b, [f.value for f in fail_on or []])
    if matched:
        typer.echo(f"--fail-on matched: {', '.join(matched)}", err=True)
        raise typer.Exit(1)


@app.command()
def merge(
    inputs: Annotated[
        list[Path] | None, typer.Option("-i", "--input", help="lineage.json to merge (repeatable).")
    ] = None,
    aliases: Annotated[
        list[str] | None,
        typer.Option(
            "--as", help="Alias for the preceding -i: `db` or `server.db` (repeatable, unique)."
        ),
    ] = None,
    output: Annotated[Path, typer.Option("-o", "--output", help="Merged output file.")] = Path(
        "merged.json"
    ),
) -> None:
    """Merge graphs from several databases into one. Ids become [alias].[schema].[name]."""
    from noesis_lineage.analysis import AnalysisInputError, load_graph, to_json
    from noesis_lineage.merge import merge_graphs

    paths, names = inputs or [], aliases or []
    if not paths:
        typer.echo("error: give at least one -i FILE --as ALIAS pair", err=True)
        raise typer.Exit(2)
    if len(paths) != len(names):
        typer.echo(
            f"error: {len(paths)} -i input(s) but {len(names)} --as alias(es); "
            "every -i needs its own --as",
            err=True,
        )
        raise typer.Exit(2)
    try:
        merged = merge_graphs([(load_graph(p), n) for p, n in zip(paths, names, strict=True)])
    except AnalysisInputError as exc:
        typer.echo(f"error: {exc}", err=True)
        raise typer.Exit(2) from None
    except GraphValidationError as exc:
        typer.echo("error: the merged graph failed validation; nothing was written:", err=True)
        for line in exc.errors[:10]:
            typer.echo(f"  {line}", err=True)
        raise typer.Exit(2) from None
    output.write_bytes(to_json(merged).encode("utf-8"))  # LF endings on every platform
    stubs = sum(1 for n in merged["nodes"] if n["type"] == "external")
    typer.echo(
        f"Wrote {output}: {len(merged['nodes'])} nodes ({stubs} unresolved external), "
        f"{len(merged['edges'])} edges from {len(paths)} inputs. Nothing was uploaded.",
        err=True,
    )


@app.command()
def unused(
    input_path: Annotated[
        Path, typer.Option("-i", "--input", help="lineage.json to inspect.")
    ] = Path("lineage.json"),
    as_json: Annotated[bool, typer.Option("--json", help="Print the report as JSON.")] = False,
    exclude_schema: Annotated[
        list[str] | None,
        typer.Option("--exclude-schema", help="Ignore objects in this schema (repeatable)."),
    ] = None,
    ignore_file: Annotated[
        Path | None,
        typer.Option(
            "--ignore-file",
            help="Glob patterns (* and ?) on node ids, one per line. "
            "Default: ./.noesis-lineage-ignore when present.",
        ),
    ] = None,
) -> None:
    """List objects not referenced by other database objects, and broken references."""
    from noesis_lineage.analysis import AnalysisInputError, load_graph, to_json
    from noesis_lineage.unused import (
        DEFAULT_IGNORE_FILE,
        find_unused,
        format_human,
        read_ignore_file,
    )

    try:
        graph = load_graph(input_path)
        if ignore_file is None and Path(DEFAULT_IGNORE_FILE).is_file():
            ignore_file = Path(DEFAULT_IGNORE_FILE)
        patterns = read_ignore_file(ignore_file) if ignore_file is not None else []
    except AnalysisInputError as exc:
        typer.echo(f"error: {exc}", err=True)
        raise typer.Exit(2) from None
    report = find_unused(graph, exclude_schemas=tuple(exclude_schema or ()), ignore=patterns)
    typer.echo(to_json(report), nl=False) if as_json else typer.echo(format_human(report))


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
