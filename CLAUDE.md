# CLAUDE.md — Noesis

**Noesis** (*Clarity, built.*) builds focused tools for the databases teams already run.

**Core products** (marketed to customers; the main site leads with these):
- **Lineage by Noesis** (Live): open-source SQL Server/PostgreSQL lineage CLI, MCP server, VS Code extension and Claude skill (free, Apache-2.0), plus the Lineage app at lineage.usenoesis.dev (`apps/lineage`: viewer, compare, hosted scans), which is paid with a limited free tier. In this repo.
- **Embed by Noesis** (Live): multi-tenant embedded dashboards for SaaS, MCP server and Claude skill. In this repo. Embed and the Lineage app are the only products with paid plans.
- **GitQL by Noesis** (Beta): Git-style version control for database schemas (PostgreSQL, MySQL, SQL Server, Oracle). Separate Go repo (`../gitQL`); free during the beta.

**Noesis Lab** (research and development, status `research` in the site registry; shown on `/lab`, never as core, even when deployed):
- **Atlas by Noesis** (Research preview): real-estate market maps, deployed at atlas.usenoesis.dev. Not sold; access is invite-only via `pnpm atlas:grant`.
- **Nook by Noesis** (Prototype, `../nook`), **Terra**, **Patchwire** and **Tandem** (Design stage: PRD and plan only, `../terra`, `../patchwire`, `../tandem`).

When a product's repo status changes, update its `lab` stage in `apps/main-site/content/products/<slug>.mdx`. A product leaves the Lab only by an explicit founder decision.

Read before non-trivial work: `../noesis_docs/7-technical-docs/TechnicalArchitecture.md`, `../noesis_docs/8-progress-and-handoffs/Execution.md`, `../noesis_docs/8-progress-and-handoffs/docs/handoffs/INDEX.md` + latest handoff, and the relevant `../noesis_docs/7-technical-docs/docs/specs/` file.

---

## Non-negotiable rules

1. **No Docker.** Do not add Dockerfiles, compose files or commands that need Docker (this includes `supabase start`, `supabase db reset` and `supabase db diff` locally). Use the remote Supabase dev project.
2. **Hosting is Vercel.** Server code runs as Next.js route handlers in the Node.js runtime. Scheduled work uses Vercel Cron. No long-running servers. One approved exception: the stateless, HMAC-authenticated Python function `apps/lineage/api/lineage_parse.py`, which only parses a catalog snapshot (no database access, no credentials). Any other non-Node function needs a founder decision.
3. **Shared Supabase database.** Every database object Noesis creates is prefixed `noesis_` (tables, enums, functions, triggers, indexes, policies). Storage buckets use `noesis-`. Never create, alter, drop or query non-prefixed objects.
4. **Schema changes only through migrations** in `supabase/migrations/`, with RLS enabled on every new table.
5. **No Supabase Auth or browser Supabase client.** Authentication uses `@noesis/auth` (email-code sign-in, `noesis_users`, `noesis_sessions`, `NOESIS_COOKIE_DOMAIN`). Never import `createBrowserClient`, `@supabase/ssr`, or `supabase.auth` anywhere.
6. **Server-only data access + `noesis_app` role.** All data access runs server-side (Server Components, Route Handlers, Server Actions) through `@noesis/auth` sessions and `withUserRls` (`set local role noesis_app; select set_config('noesis.user_id', $1, true)`). Service-role client (`@noesis/db/service`) is strictly server-only for auth internals, cron, storage, and explicit platform-admin actions.
7. **Payments only through `noesis_payment_requests`.** Workspace billing uses manual UPI QR + UTR/proof verification (`noesis_payment_requests`, `noesis_subscriptions`, `noesis_admin_actions`, `noesis-payment-proofs`). No Razorpay code or keys. Only plans in `PRODUCT_PLAN_CATALOG` (Embed and Lineage app plans) can be bought; the Lineage CLI, MCP server and extension stay free; `atlas` and `all` (Suite) remain plan values for granted or legacy workspaces but are not sold.
8. **Tenant isolation (Embed):** the tenant filter comes only from a verified embed token, is injected server-side, and every embeddable dataset must have a `tenant_column`.
9. **Customer database access never persists writes**, with statement timeouts and row caps. Datasources need a read-only login by default; a write-capable login (postgres, mysql, mssql only) is usable only after an admin/owner explicitly accepts it (`write_access_accepted`, audited), and every query still runs in a transaction that cannot persist (postgres/mysql `READ ONLY`, mssql always rolled back). Values are always bound parameters; never build SQL by string concatenation.
10. **Lineage CLI never uploads anything** unless the user runs an explicit share command.
11. **Atlas ingests no source** without its licence/terms recorded in `noesis_atlas_sources` and permitting the use.
12. **No secrets or personal contact details in code, logs or the repo.** Use Vercel env vars and `.env.local` (git-ignored).

If a task seems to need breaking a rule, stop and ask.

---

## Stack

| Area | Tech |
|---|---|
| Apps | Next.js (App Router), React, TypeScript strict, Tailwind |
| Charts / graph / maps | Apache ECharts, React Flow + ELK.js, MapLibre GL JS |
| Server | Next.js route handlers (Node.js runtime), Zod, Kysely, `pg`, `mysql2`, `mssql` |
| Data | Supabase Postgres (+ PostGIS), Supabase Storage (server-only) |
| Auth & Mail | `@noesis/auth` (6-digit email codes + `noesis_sessions`), `@noesis/mail` (nodemailer SMTP) |
| Lineage CLI | Python 3.12, uv, sqlglot, typer; drivers as extras (pyodbc, pg8000, PyMySQL, python-oracledb, snowflake-connector-python) |
| Monorepo | pnpm workspaces + Turborepo |
| Tests | Vitest, Playwright, pytest |
| Deploy | Vercel (projects: `noesis-web` → `app.usenoesis.dev`, `noesis-atlas` → `atlas.usenoesis.dev`, `noesis-lineage` → `lineage.usenoesis.dev`, `noesis-site` → `usenoesis.dev`) |

---

## Repository layout

```
apps/web              console (Embed); /lineage redirects to apps/lineage
apps/atlas            Atlas by Noesis
apps/lineage          Lineage app at lineage.usenoesis.dev (viewer, compare, hosted scans, billing)
apps/main-site        marketing site (MDX registry: core products + Noesis Lab, waitlist API)
packages/charts       ECharts React components
packages/embed-sdk    noesis-embed (React + web component)
packages/embed-mcp    @noesis/embed-mcp (stdio MCP server for Embed)
packages/query-engine dataset → SQL, connectors, tenant filter, cache
packages/auth         Custom email-code auth, sessions, CSRF, role helpers
packages/mail         SMTP mailer + branded transactional templates
packages/db           Server-only Supabase service client + `noesis_app` RLS pool
packages/shared       Zod contracts
tools/lineage-cli     Python CLI (PyPI: noesis-lineage)
tools/lineage-mcp     noesis-lineage-mcp (stdio MCP server over the CLI core)
tools/claude-skills   Claude skills: noesis-lineage, noesis-embed
supabase/migrations   SQL migrations (noesis_ only)
../noesis_docs/7-technical-docs/docs/specs            feature specs
../noesis_docs/8-progress-and-handoffs/docs/handoffs         phase handoffs + INDEX.md
../noesis_docs        all project documents (outside the public repo; phase prompts in 10-ai-workflow/prompts)
```

---

## Commands

```bash
pnpm install
pnpm dev                      # all apps (turbo)
pnpm -F web dev               # console at localhost:3000
pnpm -F atlas dev             # atlas at localhost:3001
pnpm -F main-site dev         # marketing at localhost:3002
pnpm lint && pnpm typecheck && pnpm test
pnpm test:e2e                 # Playwright

# database (remote dev project, no Docker)
supabase link --project-ref <dev-ref>
supabase migration new noesis_<change>
supabase db push              # after review
supabase gen types typescript --project-id <dev-ref> > packages/db/src/types.ts

# lineage CLI
cd tools/lineage-cli && uv sync && uv run pytest
uv run noesis-lineage scan --help

# deploy
vercel                        # preview
vercel --prod                 # production (only from main, after gates)

# Production URLs:
# Marketing: https://www.usenoesis.dev (noesis-site project; apex usenoesis.dev redirects here)
# Console:   https://app.usenoesis.dev (noesis-web project)
# Atlas:     https://atlas.usenoesis.dev (noesis-atlas project)
# Lineage:   https://lineage.usenoesis.dev (noesis-lineage project)
```

---

## Conventions

- Contracts first in `packages/shared` (Zod); infer TS types from schemas.
- Migration file names: `<timestamp>_noesis_<change>.sql`. Object names per `../noesis_docs/7-technical-docs/TechnicalArchitecture.md` §7.1.
- Route handlers: validate input with Zod, check auth and membership first, return typed errors.
- Data access: `withUserRls(userId, fn)` (`noesis_app` role + `noesis.user_id`) for user-scoped queries, `createServiceSupabase()` strictly server-only for auth internals, cron, storage, and explicit platform-admin actions. Never ship a browser Supabase client.
- TypeScript: no `any`, no default exports except Next.js pages/layouts.
- Python: type hints, `ruff`, `mypy --strict`.
- Commits: Conventional Commits; one feature per branch.
- UI: all sites (`apps/web`, `apps/atlas`, `apps/main-site`, `apps/playnoesis`) use the `impeccable` plugin skills for design, audit and polish work, on top of the shared tokens in `packages/ui`. UI changes must not alter behaviour, routes, APIs, DB or auth.

---

## Agents and workflow

Subagents in `.claude/agents/`: architect, db-engineer, fullstack, frontend, data-engineer, qa-engineer, security-reviewer, code-reviewer, handoff-writer.

- Start or resume a phase: `/phase <name>` (reads latest handoff first).
- New feature: `/spec` → approve → `/build` → `/gate`.
- security-reviewer is mandatory for: migrations, RLS, auth, API keys, embed tokens, datasources, query engine.
- Before ending any session mid-phase: `/handoff <phase>`.

---

## Phases and handoffs

- Always read `../noesis_docs/8-progress-and-handoffs/docs/handoffs/INDEX.md` and the latest handoff at session start.
- Never end a phase without a handoff from `handoff-writer` using `../noesis_docs/8-progress-and-handoffs/docs/handoffs/TEMPLATE.md`.
- Handoffs report only verified facts (commands run, outputs, commits).

---

## Don'ts

- Don't add Docker, or any dependency, without a note in the PR description explaining why.
- Don't query or modify non-`noesis_` tables in the shared database.
- Don't log query results or tenant values; log counts and hashes.
- Don't commit `.env*` files, customer data, or Atlas data without a recorded licence.
