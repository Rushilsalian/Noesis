# noesis-lineage-mcp

An MCP server for [Lineage by Noesis](../lineage-cli). Agents can summarise a `lineage.json`, find objects, trace column- or object-level impact, and render the offline viewer. The hosted viewer is <https://lineage.usenoesis.dev>. Note: `lineage_render` backed by CLI 0.1.x may reject graphs made by 0.2.0 that use new fields.

It runs locally over stdio and **uploads nothing**. There is no `share` tool. Database passwords are read from the server's environment, never from tool arguments.

## Tools

| Tool | What it does |
|---|---|
| `lineage_summary` | Counts by type and edge kind, parse summary, modules that failed to parse |
| `lineage_find` | Find objects by name (optionally by type) |
| `lineage_node` | One object: columns, in/out edges, rules |
| `lineage_impact` | Downstream blast radius or upstream provenance, per object or column |
| `lineage_render` | Write a self-contained `lineage.html` |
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

Render and scan refuse to overwrite a file that is not already a lineage file (so `package.json` or `docs/index.html` are safe). Graph text (names, rules, parse messages) is clipped to 500 characters and labelled as untrusted data.

## Install

The server depends on `noesis-lineage[mssql]`, so `lineage_scan` works for SQL Server (it still needs the Microsoft ODBC driver) and PostgreSQL. Scanning MySQL, Oracle or Snowflake is a CLI job: `uvx --from 'noesis-lineage[mysql]' noesis-lineage scan --dialect mysql …` (extras `oracle` and `snowflake` likewise).

Claude Code:

```bash
claude mcp add noesis-lineage -e NOESIS_LINEAGE_ROOT="$PWD" -- \
  uvx --from "git+https://github.com/usenoesis/Noesis#subdirectory=tools/lineage-mcp" noesis-lineage-mcp
```

Claude Desktop / other clients (`mcpServers`):

```json
{
  "noesis-lineage": {
    "command": "uvx",
    "args": ["--from", "git+https://github.com/usenoesis/Noesis#subdirectory=tools/lineage-mcp", "noesis-lineage-mcp"],
    "env": { "NOESIS_LINEAGE_ROOT": "/path/to/project" }
  }
}
```

## Develop

```bash
cd tools/lineage-mcp && uv sync && uv run pytest
```

Spec: [`docs/specs/mcp-and-skills.md`](../../docs/specs/mcp-and-skills.md).
