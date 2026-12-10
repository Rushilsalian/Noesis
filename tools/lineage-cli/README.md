# noesis-lineage

Map the tables, views, stored procedures and functions of a SQL Server or PostgreSQL database into
a lineage graph, then explore it in a single offline HTML file.

![Exploring a lineage graph in the Noesis viewer](https://raw.githubusercontent.com/usenoesis/Noesis/main/tools/lineage-cli/docs/viewer.gif)

`noesis-lineage scan` reads the catalog views of your database (read-only), parses each module
with a SQL parser (T-SQL or PostgreSQL), and writes `lineage.json`: which procedures read or write
which tables, who calls whom, foreign keys, column-to-column lineage, and the filter / join /
aggregation rules inside each module. `noesis-lineage render` turns that file into a
self-contained `lineage.html`, and `noesis-lineage impact` traces what a change would break.

## Privacy

- **`scan` and `render` never touch the network.** The only connection `scan` opens is the one
  to your database (through the ODBC driver for SQL Server, or `pg8000` for PostgreSQL). `render` writes a file whose content security
  policy forbids every network request.
- `impact` reads only the local `lineage.json`.
- **`share` is the only command that uploads anything**, and only when you run it. It shows
  the title, visibility, object count and size, and asks you to confirm (or pass `--yes`).
  Uploads include procedure logic summaries and rules, so review what you share. `login` talks
  to Noesis only to sign you in.
- Module SQL text is not stored in the output unless you pass `--include-sql`; server and
  database names are not stored unless you pass `--include-names`.
- No telemetry and no update checks.

## Install

`noesis-lineage` is on [PyPI](https://pypi.org/project/noesis-lineage/). With [uv](https://docs.astral.sh/uv/):

```bash
# run without installing
uvx noesis-lineage --help

# or install it, so `noesis-lineage` is on your PATH
uv tool install noesis-lineage       # or: pipx install noesis-lineage / pip install noesis-lineage
```

The examples below use `uvx noesis-lineage`; after `uv tool install`, plain `noesis-lineage` works too.
If `uvx` keeps an older cached version, add `--refresh` once.

Requires Python 3.12+. SQL Server scans also need a Microsoft ODBC driver for SQL Server
([ODBC Driver 18](https://learn.microsoft.com/sql/connect/odbc/download-odbc-driver-for-sql-server)
or 17). PostgreSQL scans need nothing extra.

## Quick start

```bash
# SQL authentication (the password is prompted, or read from NOESIS_MSSQL_PASSWORD)
uvx noesis-lineage scan --server myserver --database Sales --user report_reader -o lineage.json

# Windows authentication
uvx noesis-lineage scan --server myserver --database Sales --auth windows -o lineage.json

# Local development server with a self-signed certificate
uvx noesis-lineage scan --server localhost --database Sales --user me --trust-server-certificate

# PostgreSQL (the password is prompted, or read from NOESIS_PG_PASSWORD)
uvx noesis-lineage scan --dialect postgres --server db.example.com --database sales --user reader \
  --sslmode require -o lineage.json

# Build the offline viewer and open lineage.html in a browser
uvx noesis-lineage render -i lineage.json -o lineage.html

# What breaks if sales.orders.OrderDate changes? (offline, reads lineage.json)
uvx noesis-lineage impact sales.orders --column OrderDate --direction down

# Where does a view's data come from? (--json for machine-readable output)
uvx noesis-lineage impact dbo.report_v --direction up --json

# Optional: publish a private link (sign in once, then share)
uvx noesis-lineage login
uvx noesis-lineage share -i lineage.json --title "Sales DB" --visibility unlisted
```

You can also drop `lineage.json` onto the hosted viewer at
<https://lineage.usenoesis.dev>; the file is read in your browser and never uploaded.

Note: `render` in CLI 0.1.x may reject graphs made by 0.2.0 that use new fields. Upgrade the CLI to render them.

Useful `scan` options: `--dialect tsql|postgres`, `--auth sql|windows|entra` (SQL Server),
`--port` and `--sslmode` (PostgreSQL), `--schema NAME` (repeatable; parse only these schemas), `--row-counts`,
`--include-sql`, `--include-names`, `--timeout SECONDS`, `--max-objects N`, and
`--dump-catalog DIR` (also write the raw catalog snapshot, which contains module SQL, for offline
debugging). Run `noesis-lineage scan --help` for the full list.

Useful `impact` options: `-c/--column`, `-d/--direction down|up|both`, `--max-depth N` (default
20) and `--json`. Without `--column` it traces at object level.

## Permissions

The scan only runs `SELECT`s against catalog views.

**SQL Server.** The connection sets `ApplicationIntent=ReadOnly`. A login that can see the
objects works with:

- `VIEW DEFINITION` (to read module definitions from `sys.sql_modules`), and
- `VIEW DATABASE STATE` if you use `--row-counts` (it reads `sys.dm_db_partition_stats`).

`db_datareader` is not required.

**PostgreSQL.** The session is set read-only with a statement timeout. Any login that can connect
to the database works: the scan reads `pg_catalog`, which is readable by default, and needs no
`SELECT` on your tables. Only `sql` and `plpgsql` functions and procedures are parsed. With
`--row-counts`, counts are the planner's estimates (`pg_class.reltuples`).

Nothing is ever written to the scanned database.

## Output format

`lineage.json` follows graph schema v1. The JSON Schema ships inside the package and is published
at
[`packages/shared/schema/lineage-graph.v1.schema.json`](https://github.com/usenoesis/Noesis/blob/main/packages/shared/schema/lineage-graph.v1.schema.json).
Every `scan` validates its output against it before writing the file.

Nodes are tables, views, procedures, functions and `external` stubs (other databases or servers);
edges are `reads`, `writes`, `calls`, `fk` and `references`. `columnEdges` link a source column
to a target column with a kind of `direct`, `transform` or `aggregate` (plus the expression, when
there is one); `impact --column` follows them. Every view, procedure and function
carries a `parseStatus` of `ok`, `partial` or `failed`, with `parseIssues` explaining why.

## Limitations

- **Dynamic SQL** is parsed when it is a string literal (`EXEC('...')`, `sp_executesql N'...'`).
  Anything built at run time is marked `partial` with a `dynamic_sql` issue; the static parts
  of the module are still reported. SQL is never executed.
- **Encrypted modules** (SQL Server `WITH ENCRYPTION`) cannot be read: they are `failed`, and edges come only
  from `sys.sql_expression_dependencies` as `references`.
- **Triggers**, SSIS packages and SQL Agent jobs are not covered in v1. On PostgreSQL, functions
  in languages other than `sql` and `plpgsql` are not parsed.
- Column lineage comes from the parsed SQL of each statement. It is missing for `failed` modules
  and may be incomplete for `partial` ones.
- Some T-SQL (for example full-text predicates such as `CONTAINS`) is not understood by the parser
  and is reported as a `parse_error` on that module.
- Temp tables are followed within one module; a temp table filled by another procedure is
  reported as `temp_table_unresolved`.

## Licence

Apache-2.0. See `LICENSE` and `NOTICE`.
