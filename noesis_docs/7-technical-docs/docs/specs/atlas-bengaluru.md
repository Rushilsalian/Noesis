# Feature 6.6 Spec: Second Atlas City — Bengaluru (100% Open-Source Data)

**Status:** Approved (Phase 6 Autonomous Execution)  
**Target packages & apps:** `@noesis/shared`, `supabase/migrations`, `data/atlas`, `apps/atlas`, `tests/rls`

---

## 1. Goal & Scope

Expand **Noesis Atlas** from Mumbai MMR-only (`MMR`) to multi-city support starting with **Bengaluru (`BLR`)**, maintaining the **100% open-source & open-government** constraint (OSM + `data.gov.in` under GODL, zero RERA dependency).

---

## 2. City Configuration (`@noesis/shared`)

Add to `packages/shared/src/atlas.ts`:
- `AtlasCity = z.enum(['MMR', 'BLR'])`
- `ATLAS_CITY_META` map with display label, HPI city key (`Mumbai`, `Bengaluru`), bounding envelope, and initial map center/zoom:
  - `'MMR'` -> `{ label: 'Mumbai MMR', hpiCity: 'Mumbai', envelope: { minLat: 17.9, maxLat: 20.3, minLon: 72.3, maxLon: 73.9 } }`
  - `'BLR'` -> `{ label: 'Bengaluru', hpiCity: 'Bengaluru', envelope: { minLat: 12.5, maxLat: 13.5, minLon: 77.2, maxLon: 78.1 } }`
- Optional `city: AtlasCity.optional()` on `AtlasQuery` and `SummaryRequest` (defaults to `'MMR'` so all existing callers remain backwards compatible).

---

## 3. Database Migration (`20261206000300_noesis_atlas_bengaluru.sql`)

Additive migration updating Atlas schema constraints and RPCs without modifying historical migrations:
1. Widen `noesis_atlas_micromarkets_city_check`: `check (city in ('MMR', 'BLR'))`.
2. Update `noesis_atlas_assign_micromarkets`: scope `boundary_version = max(boundary_version)` **per city** (`and m2.city = m.city`, `and p.city = m.city`), so MMR and Bengaluru evolve their own boundary versions independently without cross-city interference.
3. Update `noesis_atlas_upsert_micromarkets(p_run_id, p_version, p_features, p_city default 'MMR')`: validate `p_city in ('MMR', 'BLR')`, apply city bounding envelope, scope `boundary_version` regression and overlap checks to `m.city = p_city`, and store `city = p_city`.
4. Update `noesis_atlas_upsert_projects(p_run_id, p_rows, p_city default 'MMR')`: validate `p_city in ('MMR', 'BLR')`, apply city bounding envelope (`MMR` or `BLR`), and store `city = p_city`.

*(Note: `noesis_atlas_micromarket_shapes(p_city)`, `noesis_atlas_micromarket_summary(p_city, ...)`, and `noesis_atlas_city_hpi` already parameterize `city` cleanly.)*

---

## 4. Open-Source Bengaluru Data Assets (`data/atlas/`)

1. **`data/atlas/micromarkets/blr-v1.geojson`:**
   - Non-overlapping MultiPolygon FeatureCollection of 12 Bengaluru micro-markets derived within Bengaluru Urban / Metro bounds (`77.45–77.82 E`, `12.78–13.24 N`), covering core residential, commercial/IT, and transit corridors:
     `CBD & MG Road`, `Indiranagar`, `Koramangala`, `Jayanagar & JP Nagar`, `Yeshwanthpur & Malleshwaram`, `Hebbal & Nagawara`, `Yelahanka`, `Devanahalli Airport Corridor`, `Whitefield & ITPL`, `Marathahalli & Outer Ring Road`, `Bellandur & HSR Layout`, `Sarjapur Road`, `Electronic City & Bannerghatta`.
   - Zero overlap verified by `validateBoundaries` (`geojson-check.ts`) and PostGIS `st_intersects` during DB load.
2. **`data/atlas/micromarkets/blr-locality-aliases.csv`:** Locality/pincode aliases for Bengaluru micro-markets.
3. **`data/atlas/rbi-hpi/bengaluru.csv`:** Quarterly Bengaluru House Price Index series from `data.gov.in` (GODL), loaded with `--city Bengaluru`.
4. **Script & Cron Updates (`apps/atlas/scripts/*` & `lib/ingest/*`):**
   - `load-boundaries.ts`: `--city MMR|BLR` selects `mmr-v1.geojson` vs `blr-v1.geojson` and passes `p_city`.
   - `load-hpi.ts`: `--city Mumbai|Bengaluru` (or `--all`) loads `mumbai.csv` & `bengaluru.csv`.
   - `osm-features.ts` & `/api/cron/atlas/osm`: parameterized `city` (`MMR` / `BLR`) with per-city bounding box (`MMR_BBOX`, `BLR_BBOX`) and incremental Overpass sync for both cities.

---

## 5. Multi-City Atlas UI & API Routes (`apps/atlas`)

- `query.ts` + `loaders.ts` + `/api/v1/atlas/micromarkets`, `/micromarkets/summary`, `/context/hpi`: read validated optional `city` (`MMR` | `BLR`, default `'MMR'`).
- `AtlasApp` & `FiltersBar`: city switcher (`Mumbai MMR` / `Bengaluru`) clearing stale selection/compare state on city switch, resetting `MapView` bounds-fit cleanly when the shape city changes, updating map aria-label & PNG export footer with the active city label.

---

## 6. Verification Plan
- `pnpm check:migrations`
- Push `20261206000300_noesis_atlas_bengaluru.sql` to `Rushil-dev`, run `pnpm db:types`
- Load Bengaluru micro-markets & Bengaluru HPI onto `Rushil-dev` (if `data.gov.in` CSV has Bengaluru rows or curated CSV passes check)
- `pnpm -F @noesis/shared typecheck && pnpm vitest run packages/shared`
- `pnpm -F atlas typecheck && pnpm -F atlas lint && pnpm vitest run apps/atlas`
- `pnpm -F @noesis/rls-tests exec vitest run src/atlas.test.ts`

