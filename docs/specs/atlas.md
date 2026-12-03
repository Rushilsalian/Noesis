# Spec: Phase 4 Noesis Atlas (MMR)

> Status: DRAFT, open questions resolved, awaiting approval · Author: architect · Date: 2026-12-03 · Branch: `feat/atlas`
> Inputs: `CLAUDE.md`, `prompts/phase-4-atlas.md`, `TechnicalArchitecture.md` §6–§8, `docs/handoffs/phase-3-handoff.md`, `docs/specs/embed-sdk.md`, `supabase/migrations/20261201000000_noesis_core.sql` (+ `…000100` column grant on `noesis_workspaces`), `apps/atlas`, `packages/{charts,db,shared}`.
> Binding inputs: task 4.1 source decisions by the user, 2026-12-03 (§2).
> Length note: longer than 2 pages because the phase has 8 tasks. Sections list decisions only.

## 1. Goal and non-goals
**Goal:** a signed-in member of a workspace with the Atlas plan opens `noesis-atlas`, sees ≥ 30 hand-curated MMR micro-markets as a choropleth on an OSM basemap, filters by project status and date range, opens a micro-market for its MahaRERA project list and ≥ 12 months of monthly trends, compares 2–4 micro-markets, and exports PNG/CSV. Every figure carries source, as-of date and attribution.
**Non-goals:** any price, rate or transaction-value figure (no licensed source); cities other than MMR; external geocoding; IGR ingestion (blocked); per-project pages or SEO; billing / self-serve plan purchase; Atlas in the embed SDK; vector tiles; editing data in the UI.

## 2. Sources (binding, user decision 2026-12-03)
| slug | Source | Status | Licence / terms recorded | Use | Refresh |
|---|---|---|---|---|---|
| `maharera` | MahaRERA registered projects, https://maharera.maharashtra.gov.in | `approved` | Copyright policy (https://maharera.maharashtra.gov.in/copyright-policy): free reproduction in any format without specific permission if reproduced accurately, not derogatory or misleading, source prominently acknowledged. Silent on automated access and commercial use. | Projects + derived monthly counts | Daily increment (cron), local backfill |
| `osm` | OpenStreetMap, ODbL 1.0 | `approved` | ODbL; attribution "© OpenStreetMap contributors"; derived boundary set is share-alike | Reference for hand-curated boundaries; basemap via OpenFreeMap (no key) | Manual, versioned |
| `rbi_hpi` | RBI House Price Index, Mumbai (quarterly, city level) | `approved` | RBI disclaimer (https://www.rbi.org.in/Scripts/Disclaimer.aspx): reproduce accurately and without modification, acknowledge RBI. DBIE download terms unverified → manually curated CSV only. | City context line only | Manual CSV, quarterly |
| `igr_mh` | IGR Maharashtra aggregates / ready reckoner (never Index II) | `blocked` | Terms unverified (site fails TLS; State Data Policy 2024 not found). | None this phase | n/a |

**Rejected (not seeded, no module may exist):** NHB RESIDEX (reproduction forbidden); listing portals 99acres, MagicBricks, Housing.com (terms forbid scraping/reuse); Knight Frank and similar broker reports (copyright, no reuse licence); third-party MahaRERA mirrors such as AskRera (not the original source, terms unknown; MahaRERA requires accurate reproduction from the source).

**MahaRERA access rules** (data-engineer, enforced in code): fetch only `https://maharera.maharashtra.gov.in` (host allow-list, no off-host redirects); honour `robots.txt` (checked at run start; disallow → stop); ≥ 3 s between requests, one connection, ≤ 20 requests per cron run; `User-Agent: NoesisAtlas/0.1 (+https://noesis-site.vercel.app/atlas-data)` (page states purpose and contact form; no personal data); on 403/429/CAPTCHA/unexpected HTML → run status `blocked`, set `paused_at` on the source, no retry until a human clears it. Store an **allow-list of fields only** (registration no., project name, promoter type, promoter name **only when the promoter is not an individual** (company, LLP, partnership, trust, society, authority; individuals and unknown types → name stored as `null`, shown as "Individual promoter"), district, taluka, village, locality, pincode, status, registration date, original and revised proposed completion date, units if present, lat/lon if present). No promoter contact details, PAN, addresses of individuals, documents or images. First step of 4.4 is a recon note (`docs/specs/atlas-maharera-recon.md`) listing the exact list/detail pages used; no endpoint is hard-coded in this spec.

**Attribution strings** (stored in `noesis_atlas_sources.attribution`, rendered verbatim):
- `maharera`: "Source: MahaRERA (maharera.maharashtra.gov.in). Counts and micro-market assignment derived by Noesis."
- `osm`: "© OpenStreetMap contributors (ODbL). Micro-market boundaries: Noesis, derived from OSM, ODbL." Basemap: "OpenFreeMap © OpenMapTiles Data from OpenStreetMap".
- `rbi_hpi`: "Source: Reserve Bank of India, House Price Index (Mumbai). Reproduced without modification."

## 3. Database changes (db-engineer), three migrations after `20261202000500`
Precondition: read-only check that all five `noesis_atlas_*` tables have 0 rows on `whegskwiqjcllpwkfiro`.

**`20261203000100_noesis_atlas_schema.sql`**
- `noesis_atlas_sources` + `slug text unique not null check (slug ~ '^[a-z0-9_]{2,32}$')`, `status text not null default 'blocked' check (status in ('approved','blocked'))`, `terms_url text`, `attribution text not null`, `refresh_cadence text check (in ('daily','quarterly','manual','none'))`, `approved_on date`, `approval_note text`, `paused_at timestamptz`, check `status <> 'approved' or (length(licence) > 0 and approved_on is not null)`. Status and licence change **only via reviewed migrations** (the user signs off).
- `noesis_atlas_micromarkets` + `source_id uuid not null → sources`, `district text not null`, `boundary_version int not null`, `geom_display geometry(MultiPolygon,4326) not null` (simplified at load), `label_point geometry(Point,4326) not null` (`ST_PointOnSurface`); checks `extensions.st_isvalid(geom)`, `extensions.st_isvalid(geom_display)`, `city = 'MMR'`.
- `noesis_atlas_projects` + `registration_date date`, `completion_date_original date`, `district`, `taluka`, `village`, `locality text`, `pincode text check (~ '^[0-9]{6}$')`, `match_method text not null default 'unmatched' check (in ('point','locality','village','pincode','manual','unmatched','ambiguous'))`, `content_hash text not null` (sha256 of the normalised allow-listed row). `possession_date` = current (revised) proposed completion. Indexes `noesis_atlas_projects_mm_reg_idx (micromarket_id, registration_date)`, `noesis_atlas_projects_mm_due_idx (micromarket_id, possession_date)`, `noesis_atlas_projects_unmatched_idx (source_id) where micromarket_id is null`.
- New **`noesis_atlas_locality_aliases`** `(id uuid pk, micromarket_id → micromarkets on delete cascade, kind text check (in ('locality','village','pincode')), district_norm text not null, taluka_norm text not null default '', name_norm text not null, note text, unique (kind, district_norm, taluka_norm, name_norm, micromarket_id))`. Several rows with the same key but different micro-markets mean "ambiguous" by design.
- New **`noesis_atlas_city_hpi`** `(source_id → sources, city text, quarter_start date check (extract(day)=1 and month in 1,4,7,10), index_value numeric(10,2) not null, base_period text not null, published_label text not null, unique (source_id, city, quarter_start))`.
- `noesis_atlas_ingest_runs` + `trigger text not null check (in ('cron','backfill','manual'))`, `rows_seen`, `rows_inserted`, `rows_updated`, `rows_unchanged`, `rows_rejected`, `rows_unmatched int`, `cursor jsonb`, `error_code text`; status check becomes `('running','ok','partial','blocked','error')`; `error` limited to 200 chars of fixed text (never response bodies). Partial unique index `noesis_atlas_ingest_runs_one_running_idx (source_id) where status = 'running'`.
- **Approved-source guard (DB layer):** trigger function `noesis_atlas_require_approved_source()` (`security invoker`, `set search_path = ''`) `before insert or update` on `noesis_atlas_projects`, `_micromarkets`, `_city_hpi`, `_transactions`, `_ingest_runs`: raises `source_not_approved` unless the referenced source has `status = 'approved'`.
- **Trend storage decision:** **no new metrics table and no change to `noesis_atlas_transactions`.** Trends are aggregated on read from `noesis_atlas_projects` (§4). Why: one source of truth (no rebuild step that can drift or break idempotency); the volume is small (MMR MahaRERA is tens of thousands of rows, two composite indexes cover it); status/date filters apply identically to map and trends. `noesis_atlas_transactions` stays empty, reserved for a future licensed transactions source; reusing it would put registrations in a table whose name and `txn_count`/price columns imply sales, which is exactly the misleading context MahaRERA's terms forbid. If p95 of the trends RPC exceeds 300 ms, add a `noesis_atlas_mm_monthly` materialised view in a later migration.
- RLS: enabled on the two new tables, **no policies** (server-only). `revoke all … from anon, authenticated` on all Atlas tables, and re-assert the `truncate, references, trigger, maintain` revoke.

**`20261203000200_noesis_atlas_sources_seed.sql`**: `insert … on conflict (slug) do update` of the four rows in §2 with `licence` = the quoted terms, `terms_url`, `attribution`, `approved_on = '2026-12-03'`, `approval_note = 'User decision 2026-12-03 (task 4.1)'`. `igr_mh` is `blocked` with licence "UNVERIFIED: no ingestion".

**`20261203000300_noesis_atlas_functions.sql`**: every function `set search_path = ''`, fully qualified (`extensions.st_*`), `security invoker`, execute revoked from `public, anon, authenticated` and granted to `service_role` only (routes and scripts call them with the service client after their own checks). `noesis_atlas_norm` is the only `immutable` one.
| Function | Purpose |
|---|---|
| `noesis_atlas_norm(text) returns text` | lower, unaccent-free ASCII fold of punctuation, collapse spaces, strip suffixes (`(e)`, `(w)` → `east`, `west`) |
| `noesis_atlas_access(p_workspace_id uuid, p_user_id uuid) returns text` | `'ok'` / `'not_member'` / `'no_plan'`. Atlas plans = `plan in ('atlas','all')`, defined only here |
| `noesis_atlas_ingest_begin(p_slug text, p_trigger text) returns uuid` | raises unless approved and not paused; expires `running` rows older than 15 min to `error`/`stale`; inserts the run (lock via partial unique index) |
| `noesis_atlas_ingest_finish(p_run_id, p_status, counts…, p_cursor jsonb, p_error_code)` | closes the run; on `ok`/`partial` sets `sources.last_ingested_at`; on `blocked` sets `paused_at` |
| `noesis_atlas_upsert_projects(p_run_id uuid, p_rows jsonb) returns table(inserted, updated, unchanged, rejected, unmatched int)` | ≤ 500 rows; validates types; `insert … on conflict (source_id, external_ref) do update … where content_hash is distinct from excluded.content_hash` (unchanged rows are not touched, so `updated_at` stays stable); then assigns micro-markets for touched rows |
| `noesis_atlas_assign_micromarkets(p_source_id uuid, p_only_unmatched boolean)` | order: `point` (`ST_Contains(geom, location)`, exactly one hit) → `locality` → `village` → `pincode` alias (district-scoped, taluka when present); 0 hits → `unmatched`, > 1 distinct → `ambiguous` (micromarket_id null). `manual` rows are never overwritten. Re-run after alias or boundary changes |
| `noesis_atlas_upsert_micromarkets(p_source_id, p_version int, p_features jsonb)` | `ST_GeomFromGeoJSON` → `ST_SetSRID(…,4326)` → `ST_Multi`; **rejects** (does not `ST_MakeValid`) invalid or non-polygon input; computes `geom_display = ST_SimplifyPreserveTopology(geom, 0.0001)` and `label_point`; upsert on `slug` |
| `noesis_atlas_upsert_hpi(p_source_id, p_rows jsonb)` | upsert on `(source_id, city, quarter_start)` |
| `noesis_atlas_micromarket_shapes(p_city text) returns jsonb` | FeatureCollection: `ST_AsGeoJSON(geom_display, 5)`, properties `{id, slug, name, district}`, plus `boundaryVersion` |
| `noesis_atlas_micromarket_summary(p_city, p_from date, p_to date, p_statuses text[]) returns table(...)` | per micro-market: `projects_total`, `projects_registered` (in range), `units_launched` (in range, sum where known), `units_known_projects`, `completions_due` (in range); plus a city row for unmatched/ambiguous counts |
| `noesis_atlas_trends(p_micromarket_ids uuid[], p_from date, p_to date, p_statuses text[]) returns table(micromarket_id, month date, projects_registered, units_launched, units_known_projects, completions_due)` | 1–4 ids, range ≤ 120 months (raises otherwise); `generate_series` fills empty months with 0 |
| `noesis_atlas_projects_page(p_micromarket_id, p_statuses, p_from, p_to, p_after text, p_limit int ≤ 100)` | keyset page ordered by `registration_date desc, external_ref` |

After the migrations: `pnpm db:types`. **security-reviewer is mandatory** for all three migrations.

## 4. Ingestion (data-engineer)
- **Code location:** `apps/atlas/lib/ingest/` (server-only): `registry.ts` maps `slug → module` and contains **only** `maharera`, `rbi_hpi`, `osm_boundaries`. There is no `igr_mh` module. `guard.ts` `assertSourceApproved(slug)` reads the source row and throws unless `approved`, `licence` non-empty, and not paused; every entry point (cron, backfill, loaders) calls it before any fetch, and the DB trigger is the second layer.
- **Module contract:** `fetchBatch(cursor) → {rows: unknown[], nextCursor, done}`; `normalise(row) → ProjectRow | Rejected` (Zod, length caps, allow-listed fields); writes go through the RPCs in batches of ≤ 500. Fetch: `https` only, host allow-list, 10 s timeout, 2 MB body cap, no cookies stored beyond the run.
- **Boundaries (4.3):** `data/atlas/micromarkets/mmr-v1.geojson` (≥ 30 MultiPolygons, EPSG:4326, non-overlapping, traced only from OSM data; no satellite or Google/portal imagery) with `data/atlas/micromarkets/README.md` stating ODbL 1.0, "© OpenStreetMap contributors", the method and version. `locality-aliases.csv` alongside. Loader: `pnpm atlas:load-boundaries` (validates locally, then the RPC, then `assign_micromarkets`).
- **RBI:** `data/atlas/rbi-hpi/mumbai.csv` curated by hand, values exactly as published; `pnpm atlas:load-hpi`.
- **Backfill:** `pnpm atlas:backfill --source maharera [--since 2024-01-01]` runs locally (Node 24, `node --conditions=react-server` so `@noesis/db/service`'s `server-only` import resolves; add `tsx` as a pinned devDependency only if type stripping cannot load the workspace imports). It uses the same module, rate and cursor as cron, resumes from the last cursor, and caches raw responses in git-ignored `.cache/atlas/`. Coverage target: all MMR districts (Mumbai City, Mumbai Suburban, Thane, Palghar, Raigad) registered from **2024-01-01** (≥ 23 complete months), extended back further if the polite rate allows. Writes an unmatched-locality report to `.cache/atlas/unmatched.csv` (counts per locality) for alias curation; never to logs.
- **Cron:** `apps/atlas/app/api/cron/atlas/maharera/route.ts`, `GET`, `Authorization: Bearer ${CRON_SECRET}` compared in constant time, `maxDuration = 60`, internal budget 45 s; fetches new registrations since the cursor, upserts, finishes the run. `apps/atlas/vercel.json` adds `{"path":"/api/cron/atlas/maharera","schedule":"15 1 * * *"}` (daily, Hobby-compatible). RBI and OSM have no cron.
- **Idempotency:** natural keys (`source_id, external_ref`), content-hash no-op updates, the one-running-run lock, and resumable cursors. Re-running the same batch yields `inserted = updated = 0`.
- **Logging:** run id, source slug, counts, durations, error code. Never project names, promoter names, URLs with query strings, or response bodies.

## 5. Access, contracts and routes (fullstack)
**Plan gating:** `noesis_workspaces.plan` is already not writable by `authenticated` (column grant in `…000100`). Atlas access = member (any role) **and** `plan in ('atlas','all')`. The operator grants it with `pnpm atlas:grant --workspace <uuid> --plan atlas` (service role, writes `noesis_audit_log` action `workspace.plan_change`). No UI.

**Contracts** `packages/shared/src/atlas.ts` (`z.strictObject`, inferred types): `AtlasQuery` base `{workspaceId: Uuid}`; `AtlasFilters {statuses?: ProjectStatus[], from: IsoMonth, to: IsoMonth}` (`to ≥ from`, ≤ 120 months, default last 24 months); `MicromarketShapes` (GeoJSON FeatureCollection with typed properties + `boundaryVersion`); `MicromarketSummary {rows: {micromarketId, projectsTotal, projectsRegistered, unitsLaunched, unitsKnownProjects, completionsDue}[], unmatched: {count, ambiguous}}`; `TrendsRequest {micromarketIds: Uuid[1..4], filters}` → `TrendsResponse {series: {micromarketId, points: {month, projectsRegistered, unitsLaunched, unitsKnownProjects, completionsDue}[]}[]}`; `ProjectsPage`; `HpiSeries {city, points: {quarter, value}[], basePeriod, label}`. **Every response has `meta: {sources: {slug, name, attribution, asOf}[]}`** (`asOf` = `last_ingested_at` date). No schema has a price field. New `ApiErrorCode`s: `atlas_plan_required` (403).

| Method / path (in `apps/atlas`) | Response | Cache |
|---|---|---|
| GET `/api/v1/atlas/micromarkets?workspaceId=` | `MicromarketShapes` | `private, max-age=86400`, `ETag: boundaryVersion` |
| GET `/api/v1/atlas/micromarkets/summary?workspaceId=&from=&to=&statuses=` | `MicromarketSummary` | `private, max-age=300` |
| GET `/api/v1/atlas/micromarkets/:id/projects?workspaceId=&…&after=` | `ProjectsPage` (≤ 50) | `private, max-age=300` |
| GET `/api/v1/atlas/trends?workspaceId=&ids=a,b&from=&to=&statuses=` | `TrendsResponse` | `private, max-age=300` |
| GET `/api/v1/atlas/context/hpi?workspaceId=` | `HpiSeries` | `private, max-age=86400` |
| GET `/api/cron/atlas/maharera` | counts | `no-store` |

**Sequence (every non-cron route):** `runtime='nodejs'`, `dynamic='force-dynamic'` → Zod parse query → session `getUser()` (none → 401 `unauthenticated`) → service RPC `noesis_atlas_access` (`not_member` → 404 `not_found`, so plan state does not leak; `no_plan` → 403 `atlas_plan_required`) → per-user rate limit via existing `noesis_rate_limit_hit` (120/min) → data RPC → validate response shape in tests only → JSON. Typed errors via `apiErrorBody`. The TA §8 `tiles/:z/:x/:y` route is dropped.

**Shapes decision (4.5): simplified GeoJSON, not `ST_AsMVT`.** ≥ 30 (expected 30–60) polygons simplified at 1e-4° (about 11 m) with 5-decimal coordinates are about 100–250 KB raw, < 100 KB gzipped (test budget 150 KB), fetched once and cached for a day. MVT would need a direct `pg` pooler connection (bytea through PostgREST is awkward), one gated request per tile, per-session tile caching and more code, for no gain at this size. Geometry and metrics are split: shapes are cached long; filter changes refetch only the small summary, joined in MapLibre with `promoteId: 'id'` + `setFeatureState`.

## 6. UI (frontend, `apps/atlas`)
- `/map` server component: lists the user's workspaces (session client, RLS) and checks entitlement through a server action/route; none → "Atlas is not enabled for your workspace" (no data). Selected workspace in the URL `?ws=<slug>`.
- **Map:** `maplibre-gl` (BSD-3, new dependency, pinned, lazy-loaded client component), OpenFreeMap `liberty` style, `AttributionControl` always visible (OSM + OpenFreeMap + Noesis boundaries ODbL). Choropleth on the chosen metric (projects registered / units launched / completions due / active projects), 5-class quantile legend with a "0" class and a "no data" hatch. **Project layer:** proportional circles at `label_point` sized by filtered project count (aggregate, labelled as such); individual points only for rows with source coordinates. Popups built with DOM text nodes (never `setHTML`).
- **Filters:** status multi-select, month range (default last 24 months), metric. Unmatched/ambiguous counts shown in a footnote ("N projects not assigned to a micro-market").
- **Detail panel:** name, district, KPIs, trend charts via `@noesis/charts` `LineChart`/`BarChart` (monthly), project table (name, registration no., promoter ("Individual promoter" when hidden), status, registration date, proposed completion) as published, link to MahaRERA home page. Copy says "proposed completion date (as currently registered)".
- **Compare:** 2–4 micro-markets, same metric, one multi-series line chart + table.
- **RBI context line** in the panel header: latest quarter value and base, raw values only (no derived % change), with RBI attribution.
- **Wording:** no "price", "rate", "₹/sq ft", "value" or "market size" anywhere; metric labels say "registrations" and "units" explicitly.
- **Export:** CSV built client-side from the fetched data, with leading comment lines for source, attribution, as-of and filters. PNG: charts via ECharts `getDataURL`, map via `map.getCanvas()` after `idle` (with `preserveDrawingBuffer` only during export), both composited with a footer carrying attribution, source and as-of. **Every chart, KPI, table and export shows source + as-of.**
- `next.config.ts` CSP for `/map`: `connect-src 'self' https://tiles.openfreemap.org <supabase>`, `worker-src blob:`, `img-src 'self' data: blob:`.

## 7. Vercel concerns
`noesis-atlas`, region `syd1` (co-located with the API project; users are in India, so cache aggressively). API `maxDuration = 10`, cron 60. Hobby cron runs at most daily with imprecise timing, which suits the daily MahaRERA increment. No CDN caching of gated data (`private`). New env vars on `noesis-atlas` (Preview + Production, Sensitive, names only): `SUPABASE_SECRET_KEY` (if not already set), `CRON_SECRET`, `NOESIS_RATE_LIMIT_IP_SECRET`; update `scripts/verify-env.mjs` and `.env.example`. Map budget: shapes < 150 KB gz, MapLibre chunk loaded in parallel with shapes + summary, interactive < 3 s.

## 8. Edge cases, failure modes, security
- MahaRERA blocks or changes HTML → run `blocked`, source paused, UI keeps showing the last as-of (stale data is labelled by its date, never hidden). Schema drift → rows rejected and counted; > 20 % rejected in a run → `partial` + alert log.
- Registration number reused or re-formatted → natural key is the normalised registration no.; `raw` keeps the original string.
- Revised completion dates move "completions due" between months; documented in UI copy.
- Duplicate/ambiguous locality names (e.g. same village name in two talukas) → district+taluka scoping; still ambiguous → `ambiguous`, counted, never guessed.
- Overlapping or invalid polygons → loader rejects the file; nothing partial is loaded (single RPC transaction).
- Micro-market with 0 projects → shown with the "0" class, not hidden.
- IGR or any rejected source: no module, the guard and trigger refuse, and a test asserts it.
- **Security:** service client only in route handlers and scripts (`server-only`); `workspaceId` is never trusted without `noesis_atlas_access`; non-members get 404; SSRF limited by the host allow-list; untrusted HTML parsed into allow-listed, length-capped fields; XSS: text rendering and ECharts tooltip escaping; no personal data: individual promoters' names are never stored (Q7); no secrets in code or logs; `.cache/atlas/` git-ignored; no raw MahaRERA data committed.

## 9. Test plan (qa-engineer)
| Area | Tests |
|---|---|
| Unit | normaliser fixtures (allow-list, caps, rejects), `noesis_atlas_norm` cases, cursor logic, guard refuses `igr_mh`/unknown/paused, CRON_SECRET check, CSV/PNG footer contains attribution + as-of, contracts reject price fields and > 4 ids |
| Ingestion idempotency (dev DB, test source rows created and removed by the test) | same batch twice → second run `inserted=updated=0`, `updated_at` unchanged; concurrent `ingest_begin` → one wins; stale run expiry; unmatched counted, never dropped (`rows_seen = inserted+updated+unchanged+rejected`) |
| Geometry | every micro-market: `ST_IsValid`, `ST_SRID = 4326`, `GeometryType = 'MULTIPOLYGON'`; pairwise overlap area < 1e-8 sq°; count ≥ 30; `geom_display` valid; assignment fixtures for point/locality/village/pincode/ambiguous |
| RLS / grants (`tests/rls/src/atlas.test.ts`) | all Atlas tables invisible to anon and authenticated; all `noesis_atlas_*` functions not executable by them; `plan` not updatable by an admin; trigger rejects a blocked source |
| Access control (route tests + e2e) | no session → 401; non-member → 404; member of `free` workspace → 403 `atlas_plan_required` on **every** Atlas route; entitled member → 200; cron without/with wrong secret → 401 |
| E2E (Playwright, `apps/atlas/e2e`) | map loads, filter changes choropleth, detail + trends, compare 4, CSV/PNG download contain attribution; no "price"/"₹" text on the page |
| Performance (`apps/atlas/e2e/atlas-perf.e2e.ts`) | 20 cold-cache loads against the Vercel preview: navigation → MapLibre `idle` with choropleth painted; report p50/p95 and client region; gate p95 < 3 s. Shapes payload < 150 KB gz; trends RPC p95 < 300 ms |
| Coverage report | SQL counts for the handoff: micro-markets with ≥ 1 project (≥ 30), months with data (≥ 12), unmatched % |

## 10. File ownership (disjoint; only fullstack W0 edits manifests, lockfile, `turbo.json`, `apps/atlas/next.config.ts`, `apps/atlas/vercel.json`)
| Workstream | Agent | Files |
|---|---|---|
| W0 contracts + deps | fullstack | `packages/shared/src/atlas.ts` + test, `errors.ts`, `index.ts`; `apps/atlas/package.json` (maplibre-gl, `@noesis/charts`), root `package.json` scripts, lockfile, `apps/atlas/{next.config.ts,vercel.json}`, `scripts/verify-env.mjs`, `.env.example`, `.gitignore` |
| DB | db-engineer | the three migrations, `packages/db/src/types.ts` |
| 4.3 + 4.4 | data-engineer | `data/atlas/**`, `apps/atlas/lib/ingest/**`, `apps/atlas/scripts/**`, `apps/atlas/app/api/cron/**`, `docs/specs/atlas-maharera-recon.md` |
| 4.6 | fullstack | `apps/atlas/app/api/v1/**`, `apps/atlas/lib/server/**` (access, rate limit, http) |
| 4.7 | frontend | `apps/atlas/app/map/**`, `apps/atlas/components/**`, `packages/charts/src/**` (additive only) |
| 4.8 | qa-engineer | `apps/atlas/**/*.test.ts`, `apps/atlas/e2e/**`, `apps/atlas/playwright.config.ts`, `tests/rls/src/atlas*.test.ts`, CI workflow |

**security-reviewer is mandatory** for the three migrations, the guard and ingestion fetcher, the cron route and all `/api/v1/atlas/*` routes. code-reviewer for everything.

## 11. Rule check, TA updates, open questions
**Rules:** no conflict with rules 1–10. No Docker (backfill is a local Node script, DB is the remote project). Vercel functions + Vercel Cron only. All new objects `noesis_` with RLS on and no policies. Service key server-only. Rule 7 does not apply (no customer DB). Rule 9 is enforced twice (code guard + DB trigger) and IGR is blocked. Secrets only in Vercel env / `.env.local`. **New dependencies:** `maplibre-gl` (required by TA §6.3); possibly an HTML parser (e.g. `node-html-parser`/`cheerio`) and `tsx` (dev), each justified in the PR after the recon.
**TA updates after approval:** §6.1 cron path, guard, backfill flags; §6.3 GeoJSON choice, OpenFreeMap; §6.4 plan values; §7.2 new tables and columns; §8 replace the tiles route with the five routes above.

**Open questions: resolved by the user 2026-12-03**
- **Q1** Plan gating: `plan in ('atlas','all')` grants Atlas; set by the operator script `pnpm atlas:grant` with an audit row. No entitlements table this phase.
- **Q2** Backfill depth: from **2024-01-01**.
- **Q3** Bot identification: short "Atlas data collection" page on noesis-site, linked from the User-Agent (default accepted).
- **Q4** Micro-markets: data-engineer proposes the ≥ 30 names and districts; **user approves the list before tracing**.
- **Q5** RBI context: raw index values only, no derived change (default accepted).
- **Q6** Boundary file: published in this repo under ODbL with a README notice (default accepted).
- **Q7** Promoter names: **hide individuals.** Store `promoter_type`; store the name only for non-individual promoters; display "Individual promoter" otherwise. Migration adds `promoter_type text` to `noesis_atlas_projects`; existing `developer` holds the non-individual name or null.
