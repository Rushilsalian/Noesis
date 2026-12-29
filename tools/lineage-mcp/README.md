# noesis-lineage-mcp

An MCP server for [Lineage by Noesis](https://github.com/usenoesis/Noesis/tree/main/tools/lineage-cli). Agents can summarise a `lineage.json`, find objects, trace column- or object-level impact, and render the offline viewer, compare two scans, merge databases, list unused objects and build a graph from a folder of `.sql` files. The hosted viewer is <https://lineage.usenoesis.dev>.

It runs locally over stdio and **uploads nothing**. There is no `share` tool. Database passwords are read from the server's environment, never from tool arguments.

## Tools

| Tool | What it does |
|---|---|
| `lineage_summary` | Counts by type and edge kind, parse summary, modules that failed to parse |
| `lineage_find` | Find objects by name (optionally by type) |
| `lineage_node` | One object: columns, in/out edges, rules |
| `lineage_impact` | Downstream blast radius or upstream provenance, per object or column |
| `lineage_er` | ER view: tables with primary keys and key columns, and the declared foreign keys between them; by schema or around one table |
| `lineage_render` | Write a self-contained `lineage.html` with lineage and ER diagram views |
| `lineage_diff` | Compare two `lineage.json` files: added, removed and changed objects plus findings; optional `fail_on` sets `failed` |
| `lineage_merge` | Merge several `lineage.json` files (`{path, alias}`) into one output file |
| `lineage_unused` | Objects nothing in the database references, and broken references (up to 500 items) |
| `lineage_scan_files` | Build `lineage.json` from the `.sql` files in a folder for a given dialect; no database needed |
| `lineage_scan` | Read-only catalog scan to `lineage.json` (off unless `NOESIS_LINEAGE_MCP_ALLOW_SCAN=1`) |

## Environment

| Variable | Purpose |
|---|---|
| `NOESIS_LINEAGE_ROOT` | Folder every path must stay inside (default: working directory). Paths must be relative; `..`, dot-folders, drives and UNC paths are refused |
| `NOESIS_LINEAGE_MCP_ALLOW_SCAN` | `1` enables `lineage_scan` |
| `NOESIS_LINEAGE_SCAN_DIALECT` | `tsql` (default) or `postgres` |
| `NOESIS_LINEAGE_SCAN_SERVER` / `NOESIS_LINEAGE_SCAN_DATABASE` | The one database `lineage_scan` may read |
| `NOESIS_LINEAGE_SCAN_PORT` | PostgreSQL port (default 5432) |
| `NOESIS_LINEAGE_SCAN_AUTH` | SQL Server: `sql` (default), `windows` or `entra` |
| `NOESIS_LINEAGE_SCAN_TRUST_CERT` | `1` accepts a self-signed SQL Server certificate (local dev only) |
| `NOESIS_MSSQL_USER` / `NOESIS_MSSQL_PASSWORD` | SQL Server login for scans |
| `NOESIS_PG_USER` / `NOESIS_PG_PASSWORD` / `NOESIS_PG_SSLMODE` | PostgreSQL login; TLS defaults to `require` |

Connection details are read only from this environment. The model can choose only the output file, the schemas and whether to include SQL, so a prompt-injected agent cannot send the password to another host.

`lineage_render`, `lineage_merge`, `lineage_scan_files` and `lineage_scan` are the only tools that write, and only to the output path you give them. They refuse to overwrite a file that is not already a lineage file (so `package.json` or `docs/index.html` are safe). Every path must stay inside `NOESIS_LINEAGE_ROOT`, inputs are capped at 512 MiB, `lineage_scan_files` stops at 5,000 `.sql` files and does not follow symlinks or dot-folders, and result lists are capped. Graph text (names, rules, parse messages) is clipped to 500 characters and labelled as untrusted data. No tool makes a network request or uploads anything.

## Install

The server depends on `noesis-lineage[mssql]`, so `lineage_scan` works for SQL Server (it still needs the Microsoft ODBC driver) and PostgreSQL. Scanning MySQL, Oracle or Snowflake is a CLI job: `uvx --from 'noesis-lineage[mysql]' noesis-lineage scan --dialect mysql …` (extras `oracle` and `snowflake` likewise).

Requires [uv](https://docs.astral.sh/uv/). The server needs `noesis-lineage` 0.3.0 or newer, which `uv` fetches for you.

```bash
uv tool install noesis-lineage-mcp
```

Upgrade later with `uv tool upgrade noesis-lineage-mcp`.

Claude Code:

```bash
claude mcp add noesis-lineage -e NOESIS_LINEAGE_ROOT="$PWD" "--" noesis-lineage-mcp
```

Claude Desktop (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "noesis-lineage": {
      "command": "noesis-lineage-mcp",
      "env": { "NOESIS_LINEAGE_ROOT": "/path/to/project" }
    }
  }
}
```

VS Code (`.vscode/mcp.json`):

```json
{
  "servers": {
    "noesis-lineage": {
      "type": "stdio",
      "command": "noesis-lineage-mcp",
      "env": { "NOESIS_LINEAGE_ROOT": "${workspaceFolder}" }
    }
  }
}
```

Development only (unreleased code from `main`; needs the CLI from the same checkout):

```bash
git clone https://github.com/usenoesis/Noesis && cd Noesis/tools/lineage-mcp
uv run noesis-lineage-mcp   # resolves ../lineage-cli from the repo
```

## Develop

```bash
cd tools/lineage-mcp && uv sync && uv run pytest
uv run ruff check . && uv run ruff format --check . && uv run mypy --strict src
```

Spec: [`docs/specs/mcp-and-skills.md`](https://github.com/usenoesis/Noesis/blob/main/docs/specs/mcp-and-skills.md).
