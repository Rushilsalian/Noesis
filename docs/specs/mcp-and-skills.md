# Spec — MCP servers and Claude skills for Lineage and Embed

> Status: v1 built on `uat_v1`; security review and `/gate` pending before `main` · Date: 2026-12-10
> Inputs: `CLAUDE.md`, `docs/specs/lineage.md`, `docs/specs/column-lineage-impact.md`, `docs/specs/embed-core.md`, `docs/specs/embed-sdk.md`, `tools/lineage-cli/src/noesis_lineage/`, `apps/web/app/api/v1/embed-tokens/route.ts`, `packages/shared/src/embed-auth.ts`.

## 1. Goal

Ship each product to agents in two forms, from one core:

| Product | MCP server (tools an agent calls) | Claude skill (instructions + scripts the agent runs) |
|---|---|---|
| Lineage | `tools/lineage-mcp` → `noesis-lineage-mcp` (Python, stdio) | `tools/claude-skills/noesis-lineage/` |
| Embed | `packages/embed-mcp` → `@noesis/embed-mcp` (TypeScript, stdio) | `tools/claude-skills/noesis-embed/` |

**When to use which.** MCP fits clients that call tools: Claude Desktop, Claude Code, Cursor, any MCP host. The skill fits Claude Code and claude.ai, where the agent has a shell. The skill drives the same CLI or API with no server to install. Both surfaces wrap the same code (`noesis_lineage` for Lineage, the public `/api/v1/embed-tokens` contract for Embed), so their behaviour can't drift apart.

**Non-goals (v1):** remote/HTTP MCP transport, OAuth, any tool that reads Embed console data (dashboards, datasets and datasources sit behind session cookies today), Lineage `share`, writing to customer databases.

## 2. Rules these surfaces must keep (from CLAUDE.md)

- **Lineage uploads nothing (rule 10).** The MCP server exposes no `share`, `login` or network tool. `scan` reads the catalog read-only; everything else is offline over `lineage.json`.
- **Secrets never pass through tool arguments.** Database passwords (`NOESIS_MSSQL_PASSWORD`, `NOESIS_PG_PASSWORD`) and the Embed API key (`NOESIS_API_KEY`) are read from the MCP server's environment only, so they never show up in transcripts, tool logs or model context. Tool results never echo them.
- **Read-only customer DB access (rule 9).** `lineage_scan` reuses `MssqlCatalogSource` / `PostgresCatalogSource`, which already set statement timeouts, `--max-objects` caps and bound parameters.
- **Tenant isolation (rule 8).** The Embed MCP only mints tokens through the server-side route. The tenant is fixed in the token. No tool accepts a tenant filter at query time.
- **No secrets or PII in logs (rule 12).** Servers log to stderr only, and only counts and ids.
- **Dependencies need a note.** New deps: `mcp>=1.20,<2` (Python, official SDK; tested on 1.30.0) and `@modelcontextprotocol/sdk` 1.32.2 (TS, official SDK). Reason: the MCP protocol, maintained by its authors. Nothing else.

## 3. Lineage

### 3.1 Core (exists)
`noesis_lineage.scan.run_scan`, `impact.compute_impact`, `impact.resolve_node_id`, `render.render_file`, `validate.validate_graph`. Nothing is reimplemented.

### 3.2 MCP server `tools/lineage-mcp` (Python 3.12, FastMCP, stdio)
| Tool | Input | Output | Notes |
|---|---|---|---|
| `lineage_summary` | `path` | counts by node type and edge kind, parse summary, failed or partial modules (≤50), meta without names | Offline |
| `lineage_find` | `path, query, type?, limit≤100` | matching nodes `{id, type, schema, name, parseStatus}` | Case-insensitive substring |
| `lineage_node` | `path, node` | node detail, its columns, in and out edges (≤200 each), rules | Resolves `schema.name` / `name` |
| `lineage_impact` | `path, node, column?, direction, max_depth≤100` | `ImpactResult.to_dict()` (hops capped at 500, `truncated` flag) | Same function as `noesis-lineage impact` |
| `lineage_render` | `path, output` | output path | Offline HTML |
| `lineage_scan` | `output, schemas[], include_sql=false` | written path + summary | Off unless `NOESIS_LINEAGE_MCP_ALLOW_SCAN=1`. Host, port, database, auth, user, password and TLS come **only** from env (`NOESIS_LINEAGE_SCAN_*`, `NOESIS_MSSQL_*`, `NOESIS_PG_*`; Postgres TLS defaults to `require`), so the model can't redirect credentials (security review 2026-12-10) |

- **Path sandbox:** paths must be relative and are checked lexically before any filesystem call (drives, UNC `\\host`, `..`, `~` and dot-folders are refused), then must resolve under `NOESIS_LINEAGE_ROOT` (default: the working directory), so symlinks can't escape either. Render and scan never overwrite a file that isn't already a lineage file.
- **Untrusted content:** graph text is labelled as data in the server instructions and tool descriptions, and strings are clipped to 500 characters.
- **Size cap:** refuse to load a `lineage.json` over 50 MiB, matching the graph caps in `lineage.md`.
- **Install:** `uvx noesis-lineage-mcp` (PyPI, from 0.2.0; see `lineage-platform.md` M10). Before release, development only: `uvx --from "git+https://github.com/usenoesis/Noesis#subdirectory=tools/lineage-mcp" noesis-lineage-mcp` (needs the CLI 0.2.0 on PyPI).
- **Client config:** `{"mcpServers":{"noesis-lineage":{"command":"uvx","args":["noesis-lineage-mcp"],"env":{"NOESIS_LINEAGE_ROOT":"..."}}}}`.

### 3.3 Skill `tools/claude-skills/noesis-lineage/`
- `SKILL.md`: when it triggers (SQL Server/Postgres lineage, "what breaks if I change X", "where does this column come from"); a workflow (check for `lineage.json` → scan if missing → summarise → impact → render); safety rules (never run `share` unless the user asks; passwords only via env or prompt).
- `scripts/lineage_query.py`: **stdlib only**, so it works before anything is installed. Subcommands `summary`, `find`, `node` over `lineage.json`; JSON output. Impact goes through `noesis-lineage impact --json`, so it's never reimplemented.
- `references/graph-schema.md`: node, edge and rule fields and parse-issue codes, condensed from `lineage.md` §2.

## 4. Embed

### 4.1 Core (exists)
`POST /api/v1/embed-tokens` (API key `nk_…`, server-to-server, TTL ≤ 900 s) and `MintTokenRequest` / `MintTokenResponse` in `@noesis/shared`. The SDK `noesis-embed` (React plus the `<noesis-dashboard>` web component).

### 4.2 MCP server `packages/embed-mcp` (TypeScript, stdio, `@modelcontextprotocol/sdk`)
| Tool | Input | Output | Notes |
|---|---|---|---|
| `embed_mint_token` | `dashboardId, tenantValue, userId?, allowedFilters?, fixedFilters?, expiresIn? (60–900, default 300)` | `{token, expiresAt, dashboardId}` | Validated with `MintTokenRequest` before the call; key from env |
| `embed_snippet` | `framework: nextjs-app-router \| express \| react \| web-component` (plain HTML pages use `web-component`), `dashboardId`, `tenantExpr?` | server mint route + client component code | Pure, offline |
| `embed_explain_error` | `code` | status, meaning, fix steps | From `EMBED_ERRORS` in `@noesis/shared` (`invalid_api_key`, `origin_not_allowed`, …) |
| `embed_checklist` | none | go-live checklist (tenant column, allowed origins, publish, key rotation) | Pure |

- `NOESIS_BASE_URL` (fallback `NOESIS_API_URL`) defaults to `https://app.usenoesis.dev`, https only except localhost. Requests carry no `Origin` header (the route rejects browser calls), use `redirect: 'error'` and a 10 s timeout, and the response is parsed with `MintTokenResponse`. `embed_snippet`'s `tenantExpr` must be a path on the signed-in `user` (never request data).
- Tokens are bearer credentials. Default TTL in the MCP is 300 s, and results say "test use only, mint from your server in production".
- **Install:** `node packages/embed-mcp/dist/index.js` after `pnpm -F @noesis/embed-mcp build`. The package stays `private: true` until we decide to publish to npm (then `npx @noesis/embed-mcp`).

### 4.3 Skill `tools/claude-skills/noesis-embed/`
- `SKILL.md`: when it triggers ("embed a dashboard", "multi-tenant analytics in my app", embed errors); a workflow (detect framework → add server mint route → add component → add origin in console → verify); hard rules (API key never in the browser or client bundle, tenant from the server session and never from the request body, `getToken` for refresh).
- `scripts/mint-token.mjs`: zero-dependency Node script for testing a mint with `NOESIS_API_KEY` from env.
- `references/snippets.md`: the same templates `embed_snippet` produces. `references/errors.md`: error code table.

## 5. Branches and delivery
Each branch starts from `uat_v1`, then merges back into `uat_v1` with `--no-ff`:

| Branch | Delivers | Owner agent |
|---|---|---|
| `docs/mcp-skills-plan` | this spec | architect |
| `feat/lineage-mcp` | `tools/lineage-mcp` + pytest | data-engineer |
| `feat/lineage-skill` | `tools/claude-skills/noesis-lineage` + script test | data-engineer |
| `feat/embed-mcp` | `packages/embed-mcp` + vitest | fullstack |
| `feat/embed-skill` | `tools/claude-skills/noesis-embed` | fullstack |

**Gates before `main`:** `/gate`, plus **security-reviewer** on `feat/embed-mcp` (API key handling) and `feat/lineage-mcp` (`lineage_scan`: datasource credentials and the path sandbox).

## 6. Test plan
- Lineage MCP: each tool against `tools/lineage-cli/tests/fixtures/expected/lineage.json`; sandbox escape (`../`, absolute path) refused; scan disabled by default; no network imports (`httpx` and `noesis_lineage.share` not loaded, checked in a fresh interpreter).
- Lineage skill script: `summary`, `find` and `node` against the same fixture.
- Embed MCP: request body validation (bad UUID, TTL > 900, fixed and allowed filter overlap); missing `NOESIS_API_KEY` fails clearly; mocked `fetch` checks the bearer header, no `Origin`, and response parsing; API errors mapped; the key never appears in results.
- Skills: manual run in Claude Code against a dev workspace (record in the handoff).

## 7. Verification (2026-12-10, local)
| Subproject | Command | Result |
|---|---|---|
| `tools/lineage-mcp` | `pytest` · `ruff check` · `ruff format --check` · `mypy --strict` | 13 passed · clean · clean · clean |
| `tools/lineage-mcp` | stdio smoke test (MCP client → `tools/list`, `lineage_impact`, sandbox escape) | 6 tools; impact OK; escape refused |
| `tools/claude-skills/noesis-lineage` | `pytest tools/claude-skills/tests` | 4 passed |
| `packages/embed-mcp` | `typecheck` · `lint` · `vitest` · `build` | clean · clean · 13 passed · `dist/index.js` |
| `packages/embed-mcp` | stdio smoke test (`tools/list`, `embed_explain_error`) | OK |
| `tools/claude-skills/noesis-embed` | `node --test tools/claude-skills/tests/*.test.mjs` | 3 passed |

Not yet verified: a live mint against `app.usenoesis.dev`, a live SQL Server/Postgres scan through `lineage_scan`, `uvx --from git+…` install of `lineage-mcp` (its `noesis-lineage` path source), and both skills in a real Claude Code session.

## 8. Next (v2)
1. Publish `noesis-lineage-mcp` (PyPI) and `@noesis/embed-mcp` (npm), and package the two skills as a Claude Code plugin marketplace entry.
2. Workspace-scoped API-key routes for listing dashboards and datasets, so the Embed MCP can browse without a session (needs spec + security review).
3. `lineage_diff` (two scans) once the CLI has it.
4. Remote MCP (Streamable HTTP on Vercel) for Embed, using the same API-key auth.
