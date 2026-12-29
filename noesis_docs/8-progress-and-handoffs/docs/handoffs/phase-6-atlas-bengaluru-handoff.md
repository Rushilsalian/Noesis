# Phase 6.6 Mini-Handoff — Second Atlas City: Bengaluru

**Date:** 2026-12-05  
**Status:** COMPLETE  
**Spec:** [atlas-bengaluru.md](../specs/atlas-bengaluru.md)

---

## 1. Summary of Implementation

### Shared City Metadata & Schema Contracts (`@noesis/shared`)
- Extended [packages/shared/src/atlas.ts](../../packages/shared/src/atlas.ts) with `AtlasCity` (`MMR | BLR`), `ATLAS_CITY_META` (envelopes, display labels, and HPI city keys `Mumbai` / `Bengaluru`), and optional `city` query parameters on `AtlasQuery` and `SummaryRequest`.

### Multi-City Database & Open-Source Bengaluru Data (`supabase/migrations`, `data/atlas`)
- Applied [20261206000300_noesis_atlas_bengaluru.sql](../../supabase/migrations/20261206000300_noesis_atlas_bengaluru.sql) on `Rushil-dev`:
  - Widened `noesis_atlas_micromarkets_city_check` to `city in ('MMR', 'BLR')`.
  - Updated `noesis_atlas_assign_micromarkets`, `noesis_atlas_upsert_projects`, `noesis_atlas_upsert_micromarkets`, and `noesis_atlas_replace_aliases` so per-city bounding envelopes, boundary versions, spatial joins, and locality aliases isolate cleanly per city.
- Added open-source Bengaluru data assets:
  - [blr-v1.geojson](../../data/atlas/micromarkets/blr-v1.geojson) (13 non-overlapping Bengaluru micro-markets),
  - [blr-locality-aliases.csv](../../data/atlas/micromarkets/blr-locality-aliases.csv) (22 Bengaluru locality & pincode aliases),
  - [bengaluru.csv](../../data/atlas/rbi-hpi/bengaluru.csv) (10 quarterly Bengaluru House Price Index rows from official `data.gov.in` GODL CSV).
- Loaded onto `Rushil-dev`: `13` Bengaluru micro-markets, `22` aliases (`13,804` MMR features retained cleanly), and `20` total HPI rows (`10` Mumbai + `10` Bengaluru).

### Multi-City Ingestion & Interactive City Switcher (`apps/atlas`)
- Updated [osm-features.ts](../../apps/atlas/lib/ingest/osm-features.ts), [osm-runner.ts](../../apps/atlas/lib/ingest/osm-runner.ts), [geojson-check.ts](../../apps/atlas/lib/ingest/geojson-check.ts), [load-boundaries.ts](../../apps/atlas/scripts/load-boundaries.ts), [load-hpi.ts](../../apps/atlas/scripts/load-hpi.ts), and [/api/cron/atlas/osm](../../apps/atlas/app/api/cron/atlas/osm/route.ts) to ingest both Mumbai MMR and Bengaluru.
- Updated [loaders.ts](../../apps/atlas/lib/server/loaders.ts), API routes (`/micromarkets`, `/micromarkets/summary`, `/context/hpi`), [filters-bar.tsx](../../apps/atlas/components/atlas/filters-bar.tsx), [atlas-app.tsx](../../apps/atlas/components/atlas/atlas-app.tsx), and [map-view.tsx](../../apps/atlas/components/atlas/map-view.tsx) with a live City switcher (`Mumbai MMR` / `Bengaluru`) and automatic camera bounds re-fit.

---

## 2. Verification Results

| Check | Scope | Result |
|---|---|---|
| `pnpm check:migrations` + `supabase db push` + `db:types` | Migration `20261206000300` on `Rushil-dev` & TS types | Passed (`21` files, `0` errors) |
| `load-boundaries --city BLR` + `load-hpi --city all` | Live data load onto `Rushil-dev` | Passed (`13` BLR micro-markets, `22` aliases, `20` HPI rows) |
| `pnpm vitest run packages/shared apps/atlas` | Shared contracts + Atlas ingest/routes/UI tests | Passed (`26` files, `460` passed) |
| `pnpm -F @noesis/rls-tests exec vitest run src/atlas.test.ts` | Atlas RLS, RPC privilege, source guard & entitlement tests on `Rushil-dev` | Passed (`50 passed \| 1 skipped` — documented pause-guard test) |
| `typecheck` + `lint` + `check:string-sql` + `check:no-hex` | `@noesis/shared`, `atlas`, repo static checks | Passed (`0` errors, `0` hex findings) |

