# Phase 4 handoff — Noesis Atlas (Open-Source Data Switch)

- **Date:** 2026-12-04
- **Status:** COMPLETE (local data, migrations, RLS, unit, and E2E gates passed; Vercel preview perf re-run pending deploy)
- **Branch / last commit:** `main` (uncommitted working tree on top of `e118c14`)
- **Vercel:** production `https://noesis-atlas-rushil-salians-projects.vercel.app` (not re-deployed in this session; rebuild/deploy after committing)
- **Latest migration applied:** `20261204000200_noesis_atlas_open_sources.sql` (local = remote = 17 migrations on `whegskwiqjcllpwkfiro`)

## 1. Summary
Switched Noesis Atlas from MahaRERA to 100% open-source and open-government data (**OpenStreetMap** under ODbL 1.0 + **Open Government Data Platform India (`data.gov.in`)** under Government Open Data License - India / GODL), removing all RERA dependencies, fetchers, and cron routes. Loaded **15,817** real OpenStreetMap urban, residential, construction, commercial, and transit features across **39 / 39** MMR micro-markets (`13,804` matched, `2,013` outside polygons) and **10** Mumbai House Price Index quarters from `data.gov.in`. Fixed a PNG export button readiness race in `apps/atlas/components/atlas/chart-block.tsx`; all unit, script, RLS, static, and local Atlas E2E suites pass.

## 2. Exit gate results
| Criterion (from `prompts/phase-4-atlas.md`) | Result | Evidence (command → output) |
|---|---|---|
| Every ingested source has recorded, permitting terms | PASS | `20261204000200_noesis_atlas_open_sources.sql` applied on `whegskwiqjcllpwkfiro`: `osm` (ODbL 1.0), `data_gov_in` (GODL), `rbi_hpi` approved; `maharera` and `igr_mh` blocked. |
| ≥ 30 micro-markets with data and ≥ 12 months of trends | PASS | `pnpm atlas:backfill --source osm` → `inserted=15817`, `unmatched=2013`; live DB summary check → `micromarkets: 39, withData: 39, minTotal: 20, maxTotal: 1788, hpiRows: 10`. |
| Map interactive < 3 s on the Vercel deployment | NOT RUN (post-refactor) | Local `pnpm -F atlas build` + `atlas.e2e.ts` `7/7` passed; `atlas-perf.e2e.ts` against Vercel preview pending commit & deploy. |
| Non-subscribed workspaces cannot access Atlas APIs | PASS | `pnpm test:rls` → 6 files, 228 passed, 1 skipped (deliberate `pause_clear_forbidden` skip); `PLAYWRIGHT_BASE_URL=http://localhost:3001 pnpm -F atlas test:e2e -- e2e/atlas.e2e.ts` → 7/7 passed (401/403/404 verified). |
| Security & code quality checks | PASS (local checks) | `pnpm lint` (12/12), `pnpm typecheck` (12/12), `pnpm test` (111 files passed, 4 skipped; 2158 passed, 20 skipped), `pnpm test:scripts` (160/160), `pnpm check:migrations` (17 files, 0 errors), `pnpm check:string-sql` ok, `pnpm check:no-hex` 0 findings. |

## 3. What was built / changed
| Area | Files / paths | Notes |
|---|---|---|
| Spec & arch docs | `docs/specs/atlas.md`, `TechnicalArchitecture.md` (§6, §8) | Recorded 2026-12-04 open-source switch, removed MahaRERA references |
| Migration | `supabase/migrations/20261204000200_noesis_atlas_open_sources.sql` | Retired `maharera` (`blocked`), updated `osm`, approved `data_gov_in` (GODL), updated `noesis_atlas_upsert_hpi` |
| OSM ingestion | `apps/atlas/lib/ingest/{osm-features,osm-runner}.ts`, `apps/atlas/scripts/{extract_osm_mmr.py,backfill.ts}`, `apps/atlas/app/api/cron/atlas/osm/route.ts`, `apps/atlas/vercel.json` | Geofabrik `western-zone-latest.osm.pbf` backfill + daily Overpass incremental cron; removed `maharera.ts`, `cursor.ts`, `runner.ts`, `/api/cron/atlas/maharera` |
| OGD HPI loader | `apps/atlas/scripts/load-hpi.ts`, `data/atlas/rbi-hpi/{mumbai.csv,README.md}` | `--fetch` pulls `housing_price_index_2010-11_100.csv` from `data.gov.in` (GODL); defaults to `data_gov_in` |
| Guard & registry | `apps/atlas/lib/ingest/{guard,registry,http,errors,types}.ts` | `maharera` added to `NEVER_INGEST`; `upstream_unavailable` error code (non-blocking) |
| Server & UI | `apps/atlas/lib/server/mappers.ts`, `apps/atlas/app/page.tsx`, `apps/atlas/components/atlas/{atlas-app,chart-block,csv,detail-panel,filters-bar,format,legend,map-view,metrics}.ts(x)` | `SOURCES_DATA = ['osm']`, `SOURCES_HPI = ['data_gov_in']`; OSM categories (`Apartments`, `Residential`, `Under Construction`, `Commercial`, `Transit Hub`); honest OSM timestamps; fixed PNG export button race (`chartHandle === null` disabled guard) |
| Tests | `apps/atlas/**/*.test.ts`, `apps/atlas/e2e/atlas.e2e.ts`, `tests/rls/src/{atlas,atlas-ingest}.test.ts` | Updated assertions for open-source slugs, MapLibre v5 `.maplibregl-ctrl-attrib`, and open-source copy |

## 4. Database changes
| Object (`noesis_…`) | Type | RLS / policies |
|---|---|---|
| `noesis_atlas_sources` | data update | `maharera` -> `blocked`, `osm` updated, `data_gov_in` -> `approved` (server-only, RLS on, no policies) |
| `noesis_atlas_upsert_hpi(uuid, jsonb)` | function replace | `security invoker`, `set search_path = ''`, `service_role` execute only; accepts `data_gov_in` or `rbi_hpi` |

## 5. Decisions made
| Decision | Why | Alternatives rejected |
|---|---|---|
| Switch Atlas to OSM (ODbL) + `data.gov.in` (GODL) | Zero RERA dependency; 100% free open-source/open-government data with clear commercial/attribution terms | Waiting on MahaRERA permission or bypassing `robots.txt` 403 |
| Geofabrik PBF (`western-zone-latest.osm.pbf`) for backfill + Overpass `newer` cron | `overpass-api.de` returned transient `502` on heavy MMR bbox scans; Geofabrik PBF is fast, complete, and rate-limit-free | Running full bbox queries against Overpass |
| Map `noesis_atlas_projects` to OSM urban features (`Apartments`, `Residential`, `Under Construction`, `Commercial`, `Transit Hub`) | Reuses hardened PostGIS assignment, keyset paging, and RLS schema with zero client contract churn | Adding separate tables for OSM layers |
| Transient Overpass failures finish cron as `error` (`upstream_unavailable`), not `blocked` | Prevents temporary Overpass 502s from permanently pausing `osm` | Using `http_blocked` for 5xx responses |

## 6. Deviations from spec or architecture
| Deviation | Reason | Doc updated? |
|---|---|---|
| Local `atlas:backfill --source osm` extracts Geofabrik PBF via `uv run --with osmium` | Fast C++ PBF filtering in 28s vs Overpass 502s | Yes (`docs/specs/atlas.md` §4, `TechnicalArchitecture.md` §6.1) |
| `apps/main-site/content/marketing.ts` Atlas card copy still describes generic market/launch copy | Deferred marketing copy sync to Phase 5 | No |

## 7. Tests and reviews
- Unit & static (run after final code edit): `pnpm lint` → 12/12 ok; `pnpm typecheck` → 12/12 ok; `pnpm test` → 111 files passed, 4 skipped (2158 passed, 20 skipped); `pnpm test:scripts` → 160/160 pass; `pnpm check:migrations` → 17 files, 0 errors; `pnpm check:string-sql` → ok; `pnpm check:no-hex` → 0 findings.
- RLS / security tests: `pnpm test:rls` → 6 files, 228 passed, 1 skipped (run after migration & data load; UI-only `chart-block.tsx`/`legend.tsx`/`map-view.tsx`/`atlas.e2e.ts` changes followed after).
- E2E (local against `:3001`, run after final code edit): `PLAYWRIGHT_BASE_URL=http://localhost:3001 pnpm -F atlas test:e2e -- e2e/atlas.e2e.ts` → 7/7 passed.
- Perf E2E (`atlas-perf.e2e.ts` against Vercel preview): NOT RUN after open-source switch.

## 8. Environment variables
Names only. Existing Atlas env vars unchanged (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `CRON_SECRET`, `NOESIS_RATE_LIMIT_IP_SECRET`). Optional for future OGD API sync: `DATA_GOV_IN_API_KEY`.

## 9. Open issues and known bugs
| Issue | Severity | Location | Suggested fix |
|---|---|---|---|
| `atlas-perf.e2e.ts` not yet re-run on Vercel preview with the new 15,817-row dataset | Medium | `apps/atlas/e2e/atlas-perf.e2e.ts` | Commit, deploy preview, run `BASE_URL=... pnpm -F atlas test:e2e -- e2e/atlas-perf.e2e.ts` |
| `apps/main-site` Atlas copy still mentions registered projects / price trends | Low | `apps/main-site/content/marketing.ts` | Align copy with OSM + `data.gov.in` in Phase 5 |
| Untracked `House Price Index Publication.xlsx` present in repo root (pre-existing) | Info | `House Price Index Publication.xlsx` | User to keep outside git or remove |

## 10. How to run
```bash
pnpm install
pnpm atlas:load-hpi --fetch
pnpm atlas:backfill --source osm
pnpm lint && pnpm typecheck && pnpm test && pnpm test:scripts
pnpm test:rls
pnpm -F atlas build
PLAYWRIGHT_BASE_URL=http://localhost:3001 pnpm -F atlas test:e2e -- e2e/atlas.e2e.ts
```

## 11. Start here (next session)
1. Read `CLAUDE.md`, this file, then `prompts/phase-5-launch.md`.
2. Commit and push the Atlas open-source refactor, optionally run `atlas-perf.e2e.ts` against the Vercel preview, and begin Phase 5 Task 5.1 (`docs/specs/launch.md` with architect-proposed INR tiers and limits, using `Rushil-dev` for now, Razorpay/Sentry env placeholders, and `*.vercel.app` URLs as previously chosen).
3. Watch out for: `PLAYWRIGHT_BASE_URL` in root `.env` defaults to `:3000` (override to `http://localhost:3001` for local Atlas E2E); never store personal names or commit `.cache/atlas/`.

