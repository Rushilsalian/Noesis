# @noesis/embed-mcp

An MCP server for [Embed by Noesis](../embed-sdk). Agents can generate integration code, mint short-lived test tokens for one tenant, explain embed errors, and run the go-live checklist.

Runs locally over stdio. The workspace API key is read from the server's environment, never from tool arguments, and never appears in results.

## Tools

| Tool | What it does |
|---|---|
| `embed_snippet` | Server token route + client component for `nextjs-app-router`, `express`, `react`, `web-component`. `tenantExpr` must be a path on the signed-in `user` |
| `embed_mint_token` | Mint a test token via `POST /api/v1/embed-tokens` (default 300 s, max 900 s) |
| `embed_explain_error` | Status, meaning and fixes for any Embed error code |
| `embed_checklist` | Multi-tenant go-live checklist |

## Environment

| Variable | Purpose |
|---|---|
| `NOESIS_API_KEY` | Workspace API key (`nk_…`). Needed only for `embed_mint_token` |
| `NOESIS_BASE_URL` | Default `https://app.usenoesis.dev`; https only (http allowed for localhost). `NOESIS_API_URL` is accepted as a fallback. Redirects are refused so the key is never re-sent |

## Run from the repo

```bash
pnpm install && pnpm -F @noesis/embed-mcp build
claude mcp add noesis-embed -e NOESIS_API_KEY=nk_... -- node packages/embed-mcp/dist/index.js
```

Claude Desktop / other clients (`mcpServers`):

```json
{
  "noesis-embed": {
    "command": "node",
    "args": ["/path/to/Noesis/packages/embed-mcp/dist/index.js"],
    "env": { "NOESIS_API_KEY": "nk_..." }
  }
}
```

Use a key from a test workspace. Tokens minted here are for checking a tenant's view; production tokens are minted by your own server per request.

## Develop

```bash
pnpm -F @noesis/embed-mcp typecheck && pnpm exec vitest run --project @noesis/embed-mcp
```

Spec: [`docs/specs/mcp-and-skills.md`](../../docs/specs/mcp-and-skills.md).
