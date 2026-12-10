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

## Compare, merge and find unused objects

`diff`, `merge` and `unused` read `lineage.json` files only. They make no network requests and
never connect to a database.

```bash
# What changed between two scans? Exit 1 when a --fail-on condition matches (repeatable).
uvx noesis-lineage diff base.json head.json --fail-on removed-dependents
uvx noesis-lineage diff base.json head.json --json > diff.json

# Combine graphs from several databases (every -i needs its own --as).
uvx noesis-lineage merge -i sales.json --as salesdb -i crm.json --as srv2.crm -o merged.json

# Objects nothing else in the database uses, plus broken references.
uvx noesis-lineage unused -i lineage.json --exclude-schema audit
```

**diff.** Objects are matched by node id, edges by edge id, column edges by
`fromNode|fromColumn|toNode|toColumn` and rules by `nodeId|kind|sha256(sql)[:16]`. A node counts as
`changed` when its `type`, `parseStatus`, `columns` (order ignored), `sql` (only when both graphs
carry it) or `parameters` differ. The JSON output (`diffVersion: 1`) has sorted arrays, so it is
byte-stable. Findings:

- `removed_with_dependents`: an object, or a column of a surviving object, that is gone from the
  second graph while a surviving node still depends on it (up to 50 dependents are listed).
  A node counts as a dependent when the second graph still references the removed thing, or the
  first did and the node's SQL is not known to have changed. Scan with `--include-sql` for
  fewer false positives.
- `new_parse_failure`: a module that is `failed` in the second graph and was not before.
- `new_unresolved_reference`: an `external` stub that appears only in the second graph.

`--fail-on` modes: `removed` (any node removed), `removed-dependents` (any
`removed_with_dependents` finding), `parse-regressions` (a `new_parse_failure` finding, or a node
whose `parseStatus` got worse), `any` (any difference). Exit codes: 0 = no failing change,
1 = a `--fail-on` condition matched, 2 = invalid input. Graphs with different dialects are
compared with a warning. A GitHub Actions example is in
[`examples/lineage-diff.yml`](examples/lineage-diff.yml).

**merge.** Local ids become `[alias].[schema].[name]`; an alias of the form `server.db` gives a
4-part id. An `external` stub whose id equals a rewritten id (for example `[crmdb].[dbo].[customers]`
or `[srv2].[crm].[dbo].[accounts]`) is replaced by the real node and its edges, column edges and
rules are re-pointed; other stubs stay `external`. `database` and `server` on each node come from
the alias text, and `meta.inputKind` is `merge` with one `meta.sources[]` entry per input.
`meta.databaseHash` is the sha256 of the sorted input hashes joined with newlines, and
`objectCounts` and `parseSummary` are summed. Duplicate aliases (compared case-insensitively),
a missing `--as`, or an input that is already merged exit 2. The result is validated before it is
written.

**unused.** Categories (mutually exclusive): `table_unread` (never read or written),
`table_write_only` (written, never read), `view_unread`, `procedure_uncalled`,
`function_uncalled` and `broken_reference` (a module whose parse issues name an object missing
from the catalog, or that uses an unresolved stub pointing into a database that is part of the
graph). How edges count: `reads` out of a table or view is a read; `writes` into one is a write;
`calls` and `references` into an object are uses; a table that is the parent of a foreign key
counts as used (the child side does not); self edges are ignored. Results are `confidence: low`
whenever any module has a `dynamic_sql` issue, otherwise `high`. `--exclude-schema` is
repeatable. The ignore file (`--ignore-file`, default `./.noesis-lineage-ignore` when present)
holds one glob per line (`*` and `?`, case-insensitive, `#` comments) matched against the node id
(`[dbo].[stage_*]`) or the plain `schema.name`.

Everything reported is **not referenced by database code; apps may still use it.** Check
application code, jobs and reports before removing anything.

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
