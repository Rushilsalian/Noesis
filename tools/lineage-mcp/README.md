# noesis-lineage-mcp

An MCP server for [Lineage by Noesis](../lineage-cli). Agents can summarise a `lineage.json`, find objects, trace column- or object-level impact, and render the offline viewer.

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
| `NOESIS_LINEAGE_ROOT` | Folder every path must stay inside (default: working directory) |
| `NOESIS_LINEAGE_MCP_ALLOW_SCAN` | `1` enables `lineage_scan` |
| `NOESIS_MSSQL_USER` / `NOESIS_MSSQL_PASSWORD` | SQL Server login for scans |
| `NOESIS_PG_USER` / `NOESIS_PG_PASSWORD` | PostgreSQL login for scans |

## Install

Claude Code:

```bash
claude mcp add noesis-lineage -e NOESIS_LINEAGE_ROOT="$PWD" -- \
  uvx --from "git+https://github.com/Rushilsalian/Noesis#subdirectory=tools/lineage-mcp" noesis-lineage-mcp
```

Claude Desktop / other clients (`mcpServers`):

```json
{
  "noesis-lineage": {
    "command": "uvx",
    "args": ["--from", "git+https://github.com/Rushilsalian/Noesis#subdirectory=tools/lineage-mcp", "noesis-lineage-mcp"],
    "env": { "NOESIS_LINEAGE_ROOT": "/path/to/project" }
  }
}
```

## Develop

```bash
cd tools/lineage-mcp && uv sync && uv run pytest
```

Spec: [`docs/specs/mcp-and-skills.md`](../../docs/specs/mcp-and-skills.md).
