# noesis-lineage

Map the tables, views, stored procedures and functions of a SQL Server database into a lineage
graph, then explore it in a single offline HTML file.

![Exploring a lineage graph in the Noesis viewer](https://raw.githubusercontent.com/Rushilsalian/Noesis/main/tools/lineage-cli/docs/viewer.gif)

`noesis-lineage scan` reads the catalog views of your database (read-only), parses each module
with a T-SQL parser, and writes `lineage.json`: which procedures read or write which tables, who
calls whom, foreign keys, and the filter / join / aggregation rules inside each module.
`noesis-lineage render` turns that file into a self-contained `lineage.html`.

## Privacy

- **`scan` and `render` never touch the network.** The only connection `scan` opens is the one
  to your SQL Server, made by the ODBC driver. `render` writes a file whose content security
  policy forbids every network request.
- **`share` is the only command that uploads anything**, and only when you run it. It shows
  the title, visibility, object count and size, and asks you to confirm (or pass `--yes`).
  Uploads include procedure logic summaries and rules, so review what you share. `login` talks
  to Noesis only to sign you in.
- Module SQL text is not stored in the output unless you pass `--include-sql`; server and
  database names are not stored unless you pass `--include-names`.
- No telemetry and no update checks.

## Install

`noesis-lineage` is not on PyPI yet. Install it from GitHub with [uv](https://docs.astral.sh/uv/):

```bash
# run without installing
uvx --from "git+https://github.com/Rushilsalian/Noesis#subdirectory=tools/lineage-cli" noesis-lineage --help

# or install it, so `noesis-lineage` is on your PATH
uv tool install "git+https://github.com/Rushilsalian/Noesis#subdirectory=tools/lineage-cli"
```

The examples below use `uvx noesis-lineage`. Until the PyPI release, run `noesis-lineage` after
`uv tool install`, or replace `uvx` with the full `uvx --from "git+…"` form above.

Requires Python 3.12+ and a Microsoft ODBC driver for SQL Server
([ODBC Driver 18](https://learn.microsoft.com/sql/connect/odbc/download-odbc-driver-for-sql-server)
or 17).

## Quick start

```bash
# SQL authentication (the password is prompted, or read from NOESIS_MSSQL_PASSWORD)
uvx noesis-lineage scan --server myserver --database Sales --user report_reader -o lineage.json

# Windows authentication
uvx noesis-lineage scan --server myserver --database Sales --auth windows -o lineage.json

# Local development server with a self-signed certificate
uvx noesis-lineage scan --server localhost --database Sales --user me --trust-server-certificate

# Build the offline viewer and open lineage.html in a browser
uvx noesis-lineage render -i lineage.json -o lineage.html

# Optional: publish a private link (sign in once, then share)
uvx noesis-lineage login
uvx noesis-lineage share -i lineage.json --title "Sales DB" --visibility unlisted
```

Useful `scan` options: `--schema NAME` (repeatable; parse only these schemas), `--row-counts`,
`--include-sql`, `--include-names`, `--timeout SECONDS`, `--max-objects N`, and
`--dump-catalog DIR` (also write the raw catalog snapshot, which contains module SQL, for offline
debugging). Run `noesis-lineage scan --help` for the full list.

## Permissions

The scan only runs `SELECT`s against catalog views and sets `ApplicationIntent=ReadOnly`. A
login that can see the objects works with:

- `VIEW DEFINITION` (to read module definitions from `sys.sql_modules`), and
- `VIEW DATABASE STATE` if you use `--row-counts` (it reads `sys.dm_db_partition_stats`).

`db_datareader` is not required. Nothing is ever written to the scanned database.

## Output format

`lineage.json` follows graph schema v1. The JSON Schema ships inside the package and is published
at
[`packages/shared/schema/lineage-graph.v1.schema.json`](https://github.com/Rushilsalian/Noesis/blob/main/packages/shared/schema/lineage-graph.v1.schema.json).
Every `scan` validates its output against it before writing the file.

Nodes are tables, views, procedures, functions and `external` stubs (other databases or servers);
edges are `reads`, `writes`, `calls`, `fk` and `references`. Every view, procedure and function
carries a `parseStatus` of `ok`, `partial` or `failed`, with `parseIssues` explaining why.

## Limitations

- **Dynamic SQL** is parsed when it is a string literal (`EXEC('...')`, `sp_executesql N'...'`).
  Anything built at run time is marked `partial` with a `dynamic_sql` issue; the static parts
  of the module are still reported. SQL is never executed.
- **Encrypted modules** (`WITH ENCRYPTION`) cannot be read: they are `failed`, and edges come only
  from `sys.sql_expression_dependencies` as `references`.
- **Triggers**, SSIS packages and SQL Agent jobs are not covered in v1.
- Column-level lineage through expressions is not tracked; edges carry column lists only.
- Some T-SQL (for example full-text predicates such as `CONTAINS`) is not understood by the parser
  and is reported as a `parse_error` on that module.
- Temp tables are followed within one module; a temp table filled by another procedure is
  reported as `temp_table_unresolved`.

## Licence

Apache-2.0. See `LICENSE` and `NOTICE`.
