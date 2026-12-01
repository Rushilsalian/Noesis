# Phase 4 — Noesis Atlas

## Read first
1. `CLAUDE.md`
2. `docs/handoffs/INDEX.md` + `docs/handoffs/phase-3-handoff.md`
3. `TechnicalArchitecture.md` §6, §7

Stop if the Phase 3 gate failed.

## Objective
Atlas for one city (Mumbai Metropolitan Region): micro-market map, projects, monthly trends, comparisons, all from sources whose terms permit the use.

## Tasks
| # | Task | Agent | Parallel? |
|---|---|---|---|
| 4.1 | **Data-source review (blocking):** list candidate sources (official registers, open data, licensed datasets, partner data), their terms, refresh frequency and fields. I approve which to use. Record each in `noesis_atlas_sources` with licence notes. | data-engineer + architect | First |
| 4.2 | Spec `docs/specs/atlas.md` (data model use, ingestion schedule, map interactions) | architect | After 4.1 |
| 4.3 | Micro-market boundaries for MMR (≥ 30), from a permitted source or curated by hand; load as MultiPolygon EPSG:4326 | data-engineer | After 4.1 |
| 4.4 | Ingestion: per-source modules, idempotent upserts, micro-market assignment with ST_Contains, `noesis_atlas_ingest_runs`; backfill script (local) + Vercel Cron for increments | data-engineer | After 4.3 |
| 4.5 | SQL functions: `noesis_atlas_tiles(z,x,y)` (ST_AsMVT) or simplified GeoJSON endpoint; trends aggregation function | db-engineer | Parallel with 4.4 |
| 4.6 | API routes with membership + Atlas plan checks | fullstack | After 4.5 |
| 4.7 | UI: MapLibre map, layers (micro-markets choropleth, projects), filters, micro-market detail with trend charts, compare 2–4 micro-markets, PNG/CSV export, source + as-of on every figure | frontend | After 4.6 |
| 4.8 | Tests: ingestion idempotency, geometry validity, access control, map performance | qa-engineer | Throughout |

## Exit gate
- [ ] Every ingested source has recorded, permitting terms (I sign off)
- [ ] ≥ 30 micro-markets with project data and at least 12 months of trends where the source allows
- [ ] Map interactive < 3 s on the Vercel deployment
- [ ] Non-subscribed workspaces cannot access Atlas APIs (tests)
- [ ] security-reviewer PASS; code-reviewer APPROVE

## Handoff (required)
Run **handoff-writer** → `docs/handoffs/phase-4-handoff.md`. Include sources and terms summary, coverage numbers, ingestion schedule. "Start here" → `prompts/phase-5-launch.md`.
