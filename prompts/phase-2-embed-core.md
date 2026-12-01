# Phase 2 — Noesis Embed: core console

## Read first
1. `CLAUDE.md`
2. `docs/handoffs/INDEX.md` + `docs/handoffs/phase-1-handoff.md`
3. `TechnicalArchitecture.md` §5, §7, §9

Stop if the Phase 1 gate failed.

## Objective
A workspace editor can connect a database, define datasets with a tenant column, and build a dashboard in the console, all running on Vercel.

## Tasks
| # | Task | Agent | Parallel? |
|---|---|---|---|
| 2.1 | Spec `docs/specs/embed-core.md` (dataset model, query_spec, cache, encryption) | architect | First |
| 2.2 | Contracts: `Dataset`, `QuerySpec`, `ChartSpec`, `Dashboard` in packages/shared | fullstack | After 2.1, merge first |
| 2.3 | Demo data migration: `noesis_demo_orders`, `noesis_demo_customers` (multi-tenant sample with `tenant_id`), server-only | db-engineer | Parallel |
| 2.4 | Secret encryption util (AES-256-GCM, key version) + datasource CRUD routes + connection test incl. read-only verification + schema browser | fullstack | After 2.2 |
| 2.5 | `packages/query-engine`: Kysely compilers for postgres/mysql/mssql, field validation against dataset, tenant filter injection, timeout, row cap, cache (`noesis_query_cache`), query log, usage events | fullstack | After 2.2 (separate package from 2.4) |
| 2.6 | `packages/charts`: bar, line, area, pie/donut, KPI tile, table, combo; theme tokens; INR formatting | frontend | Parallel |
| 2.7 | Console UI: datasources, dataset editor (measures/dimensions/tenant column), dashboard builder (grid layout, chart picker, filters, preview), publish | frontend | After 2.6 |
| 2.8 | Cron: purge expired cache, roll up query log | fullstack | Later |
| 2.9 | Tests: compiler snapshot tests per dialect, injection attempts on field names and values, RLS for datasets/dashboards/charts, e2e build-a-dashboard flow | qa-engineer | Throughout |

Local MSSQL can be used only from `pnpm dev` (Vercel cannot reach your laptop). On Vercel use the Supabase demo tables or a cloud database.

## Exit gate
- [ ] Datasource → dataset → dashboard with 6 charts, on the Vercel preview
- [ ] Compiler tests pass for all three dialects; no string-built SQL (grep check)
- [ ] Datasource secrets encrypted at rest; read-only check rejects a writable user
- [ ] p95 chart query: < 1.5 s cache hit, < 4 s miss on demo data
- [ ] security-reviewer PASS (query engine, datasources); code-reviewer APPROVE

## Handoff (required)
Run **handoff-writer** → `docs/handoffs/phase-2-handoff.md`. Include latency numbers, new env var names, migrations. "Start here" → `prompts/phase-3-embed-sdk.md`.
