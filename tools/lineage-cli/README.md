# noesis-lineage

Map the tables, views, stored procedures and functions of a SQL Server, PostgreSQL, MySQL (and
MariaDB), Oracle or Snowflake database into a lineage graph, then explore it in a single offline HTML file.

![Exploring a lineage graph in the Noesis viewer](https://raw.githubusercontent.com/usenoesis/Noesis/main/tools/lineage-cli/docs/viewer.gif)

`noesis-lineage scan` reads the catalog views of your database (read-only), parses each module
with a SQL parser (T-SQL, PostgreSQL, MySQL, PL/SQL or Snowflake), and writes `lineage.json`: which procedures read or write
which tables, who calls whom, foreign keys, column-to-column lineage, and the filter / join /
aggregation rules inside each module. `noesis-lineage render` turns that file into a
self-contained `lineage.html`, and `noesis-lineage impact` traces what a change would break.

## Privacy

- **`scan` and `render` never touch the network.** The only connection `scan` opens is the one
  to your database (through the ODBC driver for SQL Server, `pg8000` for PostgreSQL, or the
  optional PyMySQL, python-oracledb and Snowflake drivers). `render` writes a file whose content security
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

Requires Python 3.12+. Database drivers are optional extras, so the base install stays small:

| Database | Install | Also needs |
|---|---|---|
| SQL Server | `uvx --from 'noesis-lineage[mssql]' noesis-lineage scan …` | Microsoft [ODBC Driver 18](https://learn.microsoft.com/sql/connect/odbc/download-odbc-driver-for-sql-server) (or 17) |
| PostgreSQL | `uvx noesis-lineage scan --dialect postgres …` | nothing (pg8000 is in the base install) |
| MySQL / MariaDB | `uvx --from 'noesis-lineage[mysql]' noesis-lineage scan --dialect mysql …` | nothing (PyMySQL) |
| Oracle | `uvx --from 'noesis-lineage[oracle]' noesis-lineage scan --dialect oracle …` | nothing (python-oracledb, thin mode: no Oracle Client) |
| Snowflake | `uvx --from 'noesis-lineage[snowflake]' noesis-lineage scan --dialect snowflake …` | nothing |

With `uv tool install` or `pip install` use `noesis-lineage[mssql]` and so on. Without the extra,
`scan` exits with code 2 and prints the exact command to run. Offline commands (`render`, `impact`,
`diff`, `merge`, `unused`, `scan-files`, `scan-dbt`) need no driver.

## Quick start

```bash
# SQL authentication (the password is prompted, or read from NOESIS_MSSQL_PASSWORD).
# On Windows, pasting into the hidden prompt can change the password and fail the login
# (error 18456); set the variable first instead, e.g. in PowerShell:
#   $env:NOESIS_MSSQL_PASSWORD = Read-Host "Password"
uvx --from 'noesis-lineage[mssql]' noesis-lineage scan --server myserver --database Sales --user report_reader -o lineage.json

# Windows authentication
uvx --from 'noesis-lineage[mssql]' noesis-lineage scan --server myserver --database Sales --auth windows -o lineage.json

# Local development server with a self-signed certificate
uvx --from 'noesis-lineage[mssql]' noesis-lineage scan --server localhost --database Sales --user me --trust-server-certificate

# PostgreSQL (the password is prompted, or read from NOESIS_PG_PASSWORD)
uvx noesis-lineage scan --dialect postgres --server db.example.com --database sales --user reader \
  --sslmode require -o lineage.json

# MySQL / MariaDB, Oracle (--database is the service name), Snowflake
uvx --from 'noesis-lineage[mysql]' noesis-lineage scan --dialect mysql --server db.example.com \
  --database shop --user reader -o lineage.json
uvx --from 'noesis-lineage[oracle]' noesis-lineage scan --dialect oracle --server db.example.com \
  --database ORCLPDB1 --user reader -o lineage.json
uvx --from 'noesis-lineage[snowflake]' noesis-lineage scan --dialect snowflake --account myorg-acct \
  --database ANALYTICS --warehouse WH --role LINEAGE_READER --user me -o lineage.json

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

The viewer has two views. **Lineage** shows how data flows. **ER diagram** shows tables with their
primary and foreign keys; when a database declares no foreign keys it can guess links from column
names and types, always drawn dashed and marked as inferred. Guesses are never written to
`lineage.json`. Files that carry key details (`primaryKey`, `foreignKeys`) need a CLI, MCP server or
VS Code extension of the same release or later; older ones reject them.

You can also drop `lineage.json` onto the hosted viewer at
<https://lineage.usenoesis.dev>; the file is read in your browser and never uploaded.

Note: an older CLI may reject graphs that use newer fields: 0.1.x with graphs from 0.2.0, 0.2.x with
graphs from 0.3.0 that contain triggers, and 0.3.x with graphs from 0.4.0 that contain primary or
foreign key details. Upgrade the CLI to read them.

Useful `scan` options: `--dialect tsql|postgres|mysql|oracle|snowflake`, `--auth sql|windows|entra` (SQL Server),
`--port` and `--sslmode` (PostgreSQL, MySQL, Oracle), `--account`, `--warehouse` and `--role` (Snowflake), `--schema NAME` (repeatable; parse only these schemas), `--row-counts`,
`--include-sql`, `--include-names`, `--timeout SECONDS`, `--max-objects N`, and
`--dump-catalog DIR` (also write the raw catalog snapshot, which contains module SQL, for offline
debugging). Run `noesis-lineage scan --help` for the full list.

### Large databases

- `--timeout` is 120 seconds per catalog query and `--max-objects` is 200,000 by default. With
  `--schema`, only the selected schemas count towards the limit.
- A lineage file holds up to 200,000 objects, 1,000,000 edges and 1,000,000 column edges. Above the
  column edge limit the longest call chains are left out and the scan prints a warning; above the
  others the scan stops and asks you to use `--schema`.
- Large graphs are written with one record per line instead of indented.
- PostgreSQL partitions are part of their partitioned table: SQL that names a partition points at
  the table. Overloaded functions share one node with the lineage of every overload.

Useful `impact` options: `-c/--column`, `-d/--direction down|up|both`, `--max-depth N` (default
20) and `--json`. Without `--column` it traces at object level.

## Database permissions

Every scan is read-only and runs only fixed catalog queries; schema filters are bound parameters,
each statement has a timeout (`--timeout`) and the object count is capped (`--max-objects`).
Passwords come from the environment or a hidden prompt, never from the command line. Users come
from `--user` or `NOESIS_<DIALECT>_USER`.

| Database | Password variable | Session settings | Grant the login |
|---|---|---|---|
| SQL Server | `NOESIS_MSSQL_PASSWORD` | `ApplicationIntent=ReadOnly`, `LOCK_TIMEOUT` | `VIEW DEFINITION` |
| PostgreSQL | `NOESIS_PG_PASSWORD` | `READ ONLY`, `statement_timeout` | `CONNECT`, `USAGE` on schemas |
| MySQL / MariaDB | `NOESIS_MYSQL_PASSWORD` | `SET SESSION TRANSACTION READ ONLY`, `max_execution_time` (`max_statement_time` on MariaDB) | `SELECT` on the schemas, `SHOW VIEW`, and `SHOW_ROUTINE` (routine bodies are NULL without it and are reported as `definition_unavailable`) |
| Oracle | `NOESIS_ORACLE_PASSWORD` | `SET TRANSACTION READ ONLY`, `call_timeout` | `CREATE SESSION` and `SELECT_CATALOG_ROLE` or `SELECT ANY DICTIONARY`; `ALL_SOURCE` only shows code the user may execute |
| Snowflake | `NOESIS_SNOWFLAKE_PASSWORD` | `STATEMENT_TIMEOUT_IN_SECONDS` only | a role with just `USAGE` on the warehouse, database and schemas and `SELECT`/`REFERENCES`; Snowflake cannot make a session read-only, so the scan prints a warning and the role is the guard |

Notes per database:

- **TLS** is on and verified by default for MySQL and Oracle (`tcps`). `--sslmode disable` turns it
  off; `--trust-server-certificate` accepts a self-signed certificate. Snowflake always uses HTTPS.
- **MySQL / MariaDB**: reads `information_schema` (`TABLES`, `COLUMNS`, `VIEWS`, `ROUTINES`,
  `KEY_COLUMN_USAGE`) for every non-system schema; `--schema` limits which modules are parsed.
  There is no dependency catalog, so only parsing finds edges.
- **Oracle**: `--server` is the host, `--port` defaults to 1521 and `--database` is the service
  name. Reads `ALL_OBJECTS`, `ALL_SOURCE`, `ALL_VIEWS`, `ALL_TAB_COLUMNS`, `ALL_DEPENDENCIES`,
  `ALL_CONSTRAINTS` and `ALL_SYNONYMS`. Package procedures and functions are separate nodes named
  `schema.pkg.proc`; overloads share a node.
- **Snowflake**: `--account` (or `NOESIS_SNOWFLAKE_ACCOUNT`; `--server` is accepted as a synonym),
  `--warehouse`, `--role` and the database. Only SQL and Snowflake Scripting bodies are parsed;
  JavaScript, Python, Java and Scala bodies are reported as `unsupported_language`. Overloads
  share a node and only the first is parsed.
- `scan-files --dialect` also takes `mysql` (honours `DELIMITER`), `oracle` (`/` terminators,
  package bodies), `snowflake` (`$$` bodies) and `ansi` (sqlglot's default dialect). `scan-dbt`
  maps the `mysql`, `mariadb`, `oracle` and `snowflake` adapters.
- Dynamic SQL (`PREPARE`, `EXECUTE IMMEDIATE` with a built string) marks the module `partial` with
  a `dynamic_sql` issue; a literal string is parsed.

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

- `removed_with_dependents`: an object (including a node whose `origin` went from defined to
  `inferred`, i.e. its `CREATE` was deleted), or a column of a surviving object, that is gone from the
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

## Scan SQL files and dbt projects (no database)

`scan-files` and `scan-dbt` build the same `lineage.json` from files on disk. They need no
connection and no credentials, load no database driver and make no network requests.

```bash
# A folder of .sql files (recursive). Add --catalog to start from a catalog snapshot.
uvx noesis-lineage scan-files db --dialect tsql -o lineage.json
uvx noesis-lineage scan-files db --dialect postgres --default-schema public --catalog catalog.json

# A dbt project: reads target/manifest.json when it exists, else scans models/ for ref()/source().
uvx noesis-lineage scan-dbt . --manifest target/manifest.json -o lineage.json
```

**scan-files.** `--dialect` is `tsql` or `postgres` today; MySQL, Oracle, Snowflake and ANSI
arrive with milestone M5. `*.sql` files are read in sorted posix order and split into statements
(and into `GO` batches for `tsql`). `.gitignore` files inside the folder are honoured, dot-folders
and symlinks are skipped, and a file over 1 MB is cut at a line break and gets a `truncated`
issue. UTF-8 and UTF-16 (with BOM) files are read.

- `CREATE TABLE` gives a `table` with its columns (`origin: "ddl"`). Temp tables are skipped.
- `CREATE` / `ALTER` / `CREATE OR ALTER` / `CREATE OR REPLACE` of a view, procedure or function
  gives a module, parsed like a module from `scan`. When a name is defined twice the later
  definition (in sorted file order) wins and the node gets a `redefined` issue.
- `CREATE TRIGGER` gives a `trigger` with a `fires` edge from its table. DDL and logon triggers are
  reported as `unsupported_statement`.
- A name that is read or written but defined nowhere becomes a `table` node with
  `origin: "inferred"`.
- Statements outside those definitions (`INSERT`, `UPDATE`, `SELECT`, `EXEC` ...) belong to the
  file: it becomes a `script` node with id `[~files].[<lower-case posix path>]` and its own
  `reads` and `writes` edges. A script has no `parseStatus`; problems appear as `parseIssues`.
- Every node carries `source: {file, line}` (relative to the folder, never absolute). Inferred
  tables point at their first reference.
- `--catalog` takes a snapshot written by `scan --dump-catalog` (v1 to v4). Its objects load
  first (`origin: "catalog"`, no `source`) and DDL in the files overrides them.
- `--default-schema` names unqualified objects (default `dbo` or `public`).
- `meta.inputKind` is `files` and `meta.dialect` is set.

Not covered: `ALTER TABLE` (columns come from `CREATE TABLE` only), foreign keys declared in DDL, and column types are written in sqlglot's
normalised spelling (`INT` becomes `INTEGER`).

For CI, scan the base and head checkouts with the same command and compare them with
`diff --fail-on removed-dependents`; see [`examples/lineage-diff.yml`](examples/lineage-diff.yml).
A table whose `CREATE TABLE` is deleted while code still reads it stays in the head graph as an
`inferred` node; `diff` treats that as a removed definition (a `removed_with_dependents`
finding, and `--fail-on removed` matches), without listing the node under `nodes.removed`.

**scan-dbt.** With a manifest (`--manifest`, or `<project>/target/manifest.json` when present):

- Models, seeds, snapshots and sources become nodes with `origin: "dbt"` and
  `source.file` set to the original file. The id is `[schema].[alias or name]` of the relation.
  Materializations `table`, `incremental` and `snapshot` give a `table`; `view` and `ephemeral`
  give a `view`. Seeds and sources are tables. Disabled nodes, tests and analyses are ignored.
- `depends_on.nodes` gives `reads` edges. Where the compiled SQL (`compiled_code`, or
  `compiled_sql` in older manifests) is parsed, the same edge is reported with source `parsed`;
  models without compiled SQL keep the `dependency` edges and, for views, are `partial` with a
  `definition_unavailable` issue. Run `dbt compile` first for column lineage and rules.
- Documented columns come from the manifest. The dialect follows `metadata.adapter_type`
  (`postgres` and `redshift` give `postgres`; `sqlserver`, `fabric` and `synapse` give `tsql`).
  Other adapters are read with the postgres grammar and a warning; `--dialect` overrides.

Without a manifest the `models/` folder is scanned for `ref('x')`, `ref('pkg', 'x')` and
`source('s', 't')` (Jinja is never executed). Every model becomes a `view` in schema `dbt`,
marked `partial` with `jinja_unrendered` (a `table` cannot carry a `parseStatus`); seeds in
`seeds/` are tables, sources are tables in schema `s`, and a `ref()` to a model that is not in the
folder is an `inferred` table. There are no column edges or rules in this mode.

The test fixture in `tests/fixtures/dbt` is hand-written and modelled on the
[dbt-labs/jaffle_shop](https://github.com/dbt-labs/jaffle_shop) sample (Apache-2.0, copyright
dbt Labs); no files were copied.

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

Nodes are tables, views, procedures, functions, triggers and `external` stubs (other databases or
servers); edges are `reads`, `writes`, `calls`, `fk`, `references` and `fires` (table to trigger). `columnEdges` link a source column
to a target column with a kind of `direct`, `transform` or `aggregate` (plus the expression, when
there is one); `impact --column` follows them. Every view, procedure, function
and trigger carries a `parseStatus` of `ok`, `partial` or `failed`, with `parseIssues` explaining why.

### Triggers

SQL Server and PostgreSQL table and view triggers are nodes with
`trigger: {timing, events, enabled}`. Disabled triggers stay in the graph with `enabled: false`.

- **SQL Server:** the id is `[schema].[trigger]`. `inserted` and `deleted` in the body are the table
  the trigger is on, so column lineage starts at that table.
- **PostgreSQL:** the id is `[schema].[table.trigger]`, and the trigger `calls` its function. `NEW` and
  `OLD` in the function are the rows of every table it is bound to. Above 50 tables, only object
  edges are kept and the function gets a `truncated` issue.
- `unused` does not count a trigger as a use of its own table. Such a table is reported with low
  confidence, because writing to it runs code.

Graphs with triggers use values that older versions reject: update the CLI, MCP server, extension
and viewer together.

## Limitations

- **Dynamic SQL** is parsed when it is a string literal (`EXEC('...')`, `sp_executesql N'...'`).
  Anything built at run time is marked `partial` with a `dynamic_sql` issue; the static parts
  of the module are still reported. SQL is never executed.
- **Encrypted modules** (SQL Server `WITH ENCRYPTION`) cannot be read: they are `failed`, and edges come only
  from `sys.sql_expression_dependencies` as `references`.
- DDL, logon and server **triggers**, and triggers in MySQL and Oracle, are not covered. A live MySQL
  or Oracle scan prints a warning.
- SSIS packages and SQL Agent jobs are not covered. On PostgreSQL, functions in languages other than `sql` and `plpgsql` are not parsed.
- Column lineage comes from the parsed SQL of each statement. It is missing for `failed` modules
  and may be incomplete for `partial` ones.
- Some T-SQL (for example full-text predicates such as `CONTAINS`) is not understood by the parser
  and is reported as a `parse_error` on that module.
- Temp tables are followed within one module; a temp table filled by another procedure is
  reported as `temp_table_unresolved`.

## Licence

Apache-2.0. See `LICENSE` and `NOTICE`.
