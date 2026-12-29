# Noesis

**Clarity, built.** Noesis is a multi-product studio building focused software, in a single pnpm + Turborepo monorepo.

| Family | Product | Status | What it does |
|---|---|---|---|
| Data | **Lineage by Noesis** | Live | Open-source CLI + viewer that maps SQL Server/Postgres tables, views and stored procedures |
| Data | **Embed by Noesis** | Live | Multi-tenant embedded dashboards for SaaS products |
| Geo | **Atlas by Noesis** | Live | Real-estate market maps and trends |
| Geo | **Terra by Noesis** | Early access | Versioned location data and site scoring that powers Atlas |
| Developer & AI | **Patchwire by Noesis** | Early access | Verified PRs for third-party API changes |
| Developer & AI | **Tandem by Noesis** | Early access | Shared live AI agent sessions |
| Cloud | **Nook by Noesis** | Early access | Hosting for 1–10 user apps |

## Lineage at a glance

```
noesis-lineage scan  →  read catalog (read-only)  →  parse SQL with sqlglot
                     →  build graph  →  lineage.json  →  lineage.html / /lineage viewer
                     →  (optional, explicit) share
```

`scan` and `render` never touch the network. Only the explicit `share` command uploads anything.
See [`tools/lineage-cli/README.md`](tools/lineage-cli/README.md) for install and usage.

```bash
uvx noesis-lineage --help
```

## Repository layout

```
apps/web              console (Embed) and /lineage viewer
apps/atlas            Atlas by Noesis
apps/main-site        studio marketing site
packages/charts       ECharts React components
packages/embed-sdk    noesis-embed (React + web component)
packages/query-engine dataset → SQL, connectors, tenant filter, cache
packages/auth         email-code auth, sessions, CSRF, role helpers
packages/mail         SMTP mailer + transactional templates
packages/db           server-only Supabase service client + RLS pool
packages/shared       Zod contracts
tools/lineage-cli     Python CLI (PyPI: noesis-lineage)
supabase/migrations   SQL migrations (noesis_ prefix, RLS on every table)
docs/                 specs and phase handoffs
```

## Tech stack

Next.js (App Router) · React · TypeScript (strict) · Tailwind · Apache ECharts · React Flow + ELK.js · MapLibre GL JS · Zod · Kysely · Supabase Postgres + PostGIS · Python 3.12 + uv + sqlglot · Vitest · Playwright · pytest · Vercel

## Production URLs

| App | Domain | Vercel Project |
|-----|--------|----------------|
| Marketing Site | https://usenoesis.dev | `noesis-site` |
| Console (Embed + Lineage) | https://app.usenoesis.dev | `noesis-web` |
| Atlas | https://atlas.usenoesis.dev | `noesis-atlas` |

All apps share authentication via `NOESIS_COOKIE_DOMAIN=.usenoesis.dev`.

## Getting started

Requires Node.js, pnpm, and (for the CLI) Python 3.12+ with uv.

```bash
pnpm install
pnpm dev                 # all apps
pnpm -F web dev          # console        → localhost:3000
pnpm -F atlas dev        # atlas          → localhost:3001
pnpm -F main-site dev    # marketing site → localhost:3002

pnpm lint && pnpm typecheck && pnpm test
pnpm test:e2e            # Playwright
```

Lineage CLI:

```bash
cd tools/lineage-cli
uv sync && uv run pytest
uv run noesis-lineage scan --help
```

Copy the required variables into `.env.local` (git-ignored). Never commit secrets.

## Database

Noesis uses a shared Supabase Postgres project. There is no Docker and no local Supabase stack.

- Every object is prefixed `noesis_` (storage buckets: `noesis-`).
- Schema changes go only through `supabase/migrations/<timestamp>_noesis_<change>.sql`, with RLS enabled on every new table.
- Apply migrations to the remote **dev** project first and review before production.

```bash
supabase link --project-ref <dev-ref>
supabase migration new noesis_<change>
supabase db push
```

## Principles

- Server-only data access; the service-role key never reaches the browser.
- Embed tenant isolation comes only from a verified embed token, injected server-side.
- Customer database access is read-only, with timeouts, row caps and bound parameters.
- Lineage never uploads anything unless you run an explicit share command.
- Atlas ingests no data source without its licence recorded.

## Documentation

- [`Overview.md`](Overview.md): product overview
- [`TechnicalArchitecture.md`](TechnicalArchitecture.md): system design
- [`Execution.md`](Execution.md): phases and workflow
- [`docs/specs/`](docs/specs): feature specs
- [`docs/handoffs/`](docs/handoffs): phase handoffs
- [`CLAUDE.md`](CLAUDE.md): rules for AI-assisted development

## Contributing

One feature per branch, Conventional Commits, and `pnpm lint && pnpm typecheck && pnpm test` passing before a PR. New dependencies need a note in the PR description explaining why.

## License

The Lineage CLI is open source, see [`tools/lineage-cli/LICENSE`](tools/lineage-cli/LICENSE). Other components: see each package.
