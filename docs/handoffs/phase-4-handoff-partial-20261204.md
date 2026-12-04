# Phase 4 handoff — Noesis Atlas (PARTIAL)

- **Date:** 2026-12-04
- **Status:** PARTIAL (gate met except project data/trends, blocked on MahaRERA permission, and RBI values; nothing merged)
- **Branch / last commit:** `feat/atlas` @ `1b85c25` (pushed; 24 commits ahead of `main`; working tree clean when verified). Draft PR: #10 (draft) https://github.com/Rushilsalian/Noesis/pull/10.
- **Vercel:** preview `https://noesis-atlas-6awxes8r0-rushil-salians-projects.vercel.app` (built from `e083a97`; orchestrator-reported) · production n/a (not deployed)
- **Latest migration applied:** `20261204000100_noesis_atlas_q7_allowlist.sql` (local and remote lists match through this file; verified)

Labels: "verified" = re-run by the handoff writer on 2026-12-04. "orchestrator-reported" = stated by the launching agent, not re-run.

## 1. Summary
Phase 4 delivered the Atlas schema, source/terms registry, 39 micro-market boundaries with 1,182 locality aliases, the Atlas app (map, API, rate limiting, access control), ingestion code (daily cron, local backfill, manual loaders) and the plan-grant tool. The MahaRERA fetcher is deliberately disabled because robots.txt returns 403 and the user chose to ask MahaRERA for permission. There are 0 projects, 0 transactions and 0 HPI rows, so project data, trends and the RBI series are not delivered and the exit gate is not fully met.

## 2. Exit gate results
The phase prompt `prompts/phase-4-atlas.md` was not re-read by the writer. Criteria below are grouped by what the orchestrator reported and what was verified.

| Criterion | Result | Evidence (command → output) |
|---|---|---|
| Lint | PASS (verified) | `pnpm lint` → 12/12 tasks successful |
| Typecheck | PASS (verified) | `pnpm typecheck` → 12/12 tasks successful |
| Unit tests (repo) | PASS (verified) | `pnpm test` → 105 files passed, 4 skipped; 2092 tests passed, 20 skipped |
| No string SQL | PASS (verified) | `node scripts/check-no-string-sql.mjs` → ok |
| Migration prefix | PASS (verified) | `node scripts/check-migration-prefix.mjs` → 16 files, 0 errors, 3 warnings (dynamic `%I` identifiers, in migrations from earlier phases) |
| Script tests | PASS (verified) | `node --test scripts/*.test.mjs` → 142 pass, 0 fail |
| Embed size | PASS (verified) | `node scripts/check-embed-size.mjs` → ok |
| Migrations applied | PASS (verified) | `pnpm supabase migration list --linked` → 16 local = 16 remote, last `20261204000100` |
| Atlas tables populated | PARTIAL (verified) | read-only counts: sources 4, micromarkets 39, aliases 1182, projects 0, transactions 0, city_hpi 0, ingest_runs 2 |
| Atlas DB (RLS/grants) suites | PASS (orchestrator-reported) | 75 passed / 1 skipped (pause guard; checked manually in a rolled-back DO block: service_role clear → `pause_clear_forbidden`) |
| Atlas unit tests | PASS (orchestrator-reported) | 199/199 |
| E2E against preview | PARTIAL (orchestrator-reported) | 2 access-control tests passed, 5 skipped (need project data) |
| Map perf (boundaries only) | NOT MET WITH DATA (orchestrator-reported) | 20 cold loads from India, `ATLAS_PERF_BOUNDARIES_ONLY=1`: p50 2235 / p95 2448 / max 2660 ms; before optimisation p50 2184 / p95 3244. Must re-measure with project data. |
| Project data and trends | FAIL / BLOCKED | 0 projects; MahaRERA access unconfirmed |
| RBI HPI values | FAIL / BLOCKED | CSV header-only; user to supply values |
| Production security e2e (Phase 3 rule) | NOT RUN | runs only at phase end before merge |
| User source sign-off | NOT RUN | to be recorded at phase end |

## 3. What was built
| Area | Files / paths | Notes |
|---|---|---|
| Atlas app | `apps/atlas/` (`app`, `components`, `lib`, `proxy.ts`, `e2e`, `scripts`, `vercel.json`) | Initial map data server-rendered; GeoJSON, not tiles |
| Ingestion | `apps/atlas/scripts/` | Commands: `atlas:backfill`, `atlas:load-boundaries`, `atlas:load-hpi`, `atlas:grant` |
| Cron | `/api/cron/atlas/maharera`, daily 01:15 UTC (orchestrator-reported) | Refuses before beginning a run while access is unconfirmed |
| Boundaries | `data/atlas/micromarkets/` (list in `PROPOSAL.md`) | 39 areas traced from OSM; MultiPolygon/4326; display geometry about 78 KB raw (orchestrator-reported) |
| Recon | `docs/specs/atlas-maharera-recon.md` | robots.txt 403; search/detail pages not yet recon'd |
| Migrations | `supabase/migrations/20261203000100`, `000200`, `000300`, `20261204000100` | schema, sources seed, functions, Q7 allow-list + `replace_aliases` |
| Architecture doc | `TechnicalArchitecture.md` sections 6, 7.2, 8 | Updated in `1b85c25` |

## 4. Database changes
| Object | Type | RLS / policies |
|---|---|---|
| `noesis_atlas_sources` | table | RLS on (see migration `20261203000100`) |
| `noesis_atlas_micromarkets` | table | RLS on |
| `noesis_atlas_locality_aliases` | table | RLS on |
| `noesis_atlas_projects` | table | RLS on |
| `noesis_atlas_transactions` | table | RLS on |
| `noesis_atlas_city_hpi` | table | RLS on |
| `noesis_atlas_ingest_runs` | table | RLS on |
| Functions in `20261203000300`, `20261204000100` (incl. `replace_aliases`, pause guard) | functions | Grants covered by Atlas DB tests |

The "RLS on" entries rest on the migrations' security reviews (orchestrator-reported). The writer did not query `pg_policies`. Row counts were verified, and `ingest_runs` has 2 rows. Orchestrator check (read-only, 2026-12-04): both rows are source `osm`, trigger `manual`, status `ok` — the two boundary loads (initial load and the reload through `noesis_atlas_replace_aliases`). No cron or MahaRERA run exists.

## 5. Decisions made
| Decision | Why | Alternatives rejected |
|---|---|---|
| Approved sources (user, 2026-12-03): `maharera` (copyright policy: free reproduction, accurate, not misleading, prominent acknowledgement; silent on automated access), `osm` (ODbL), `rbi_hpi` (RBI disclaimer: reproduce accurately, unmodified, with acknowledgement; DBIE terms unverified so manual CSV) | Licence/terms recorded per rule 9 | NHB RESIDEX, listing portals, Knight Frank, third-party MahaRERA mirrors (rejected) |
| `igr_mh` blocked | Terms unverified: site TLS failure, State Data Policy 2024 not found | n/a |
| Email MahaRERA and keep fetcher disabled (`MAHARERA_ACCESS_CONFIRMED=false` plus approval-note marker via a reviewed migration) | robots.txt 403 | Scraping without permission |
| RBI PDF not circumvented | It sits behind a bot challenge | Bypassing the challenge |
| 39 micro-markets traced from OSM | Approved list in `PROPOSAL.md` | n/a |

## 6. Deviations from spec or architecture
| Deviation | Reason | Doc updated? |
|---|---|---|
| GeoJSON instead of tiles | Small display geometry (about 78 KB raw) | Orchestrator-reported: TA updated |
| Rate limit runs concurrently with access check (spec: access first) | Latency | Same |
| Caching: private no-cache with content-hash ETag (shapes/HPI); max-age=60 for others (spec 86400/300) | Correctness with entitlement changes | Same |
| Verbatim source names/attributions exempt from banned wording | Terms require accurate attribution | Not confirmed |
| Entitlement shown on /map from the server result | Avoids client-side drift | Not confirmed |
| 400 details only for signed-in callers | Limits information leakage | Not confirmed |
| `maplibre-gl` pinned to 5.24.1 (6.x exists) | Stability | n/a |
| First preview build failed on an ISO-8859-1 file | Fixed (UTF-8 encoding) in `2b3b6a1` | n/a |

## 7. Tests and reviews
- Unit (verified): `pnpm test` → 2092 passed, 20 skipped. Atlas unit 199/199 (orchestrator-reported).
- E2E (orchestrator-reported): against preview, 2 passed, 5 skipped.
- RLS / security tests (orchestrator-reported): Atlas DB suites 75 passed, 1 skipped.
- code-reviewer (orchestrator-reported): REQUEST CHANGES → APPROVE.
- security-reviewer (orchestrator-reported): migrations FAIL → FAIL → PASS (3 rounds); `20261204000100` PASS after a MED fix; app code FAIL → PASS → PASS (3 rounds).

## 8. Environment variables
Names only.
- Vercel `noesis-atlas`, Preview and Production, sensitive (orchestrator-reported): `SUPABASE_SECRET_KEY`, `NOESIS_RATE_LIMIT_IP_SECRET`, `CRON_SECRET`.
- `NOESIS_RATE_LIMIT_IP_SECRET` is no longer required by Atlas and can be removed.
- Local: `apps/atlas/.env.local` holds the same names (git-ignored).
- Flags: `MAHARERA_ACCESS_CONFIRMED` (code flag, currently false), `ATLAS_PERF_BOUNDARIES_ONLY` (perf test only).

## 9. Open issues and known bugs
| Issue | Severity | Location | Suggested fix |
|---|---|---|---|
| MahaRERA permission pending; no project data | High (blocks gate) | `apps/atlas/scripts/`, `docs/specs/atlas-maharera-recon.md` | Await reply, then record it in a reviewed migration and flip the flag |
| Normaliser field names are assumptions based on fixtures | Medium | Atlas ingestion normaliser | Recon search/detail pages after permission |
| RBI values missing (CSV header-only) | Medium | `apps/atlas/scripts/` (`atlas:load-hpi` input CSV) | User supplies values |
| Nonce CSP and baseline headers missing on atlas routes (security L3) | Low/Medium | `apps/atlas/proxy.ts`, `apps/atlas/next.config.ts` | Add before GA or before any third-party scripts |
| `replace_aliases` deletes by exact note; alias cleanup across boundary versions | Low | `supabase/migrations/20261204000100_noesis_atlas_q7_allowlist.sql` | Handle before any v2 boundary file |
| `grant.ts` writes the audit row before a no-op update | Low | `apps/atlas/scripts/` (grant) | Reorder |
| Pairwise overlap check is a JS proxy; pincode tier untested (no pincode aliases) | Low | boundary loader | Test when pincode aliases exist |
| `packages/query-engine/src/compiler/compiler.test.ts` is not UTF-8 (pre-existing) | Low | that file | Re-encode |
| `NOESIS_RATE_LIMIT_IP_SECRET` value was printed into a subagent transcript | Medium | secrets | Add to the user's key rotation |
| Production security e2e not yet run | Required before merge | Phase 3 rule | Run at phase end |
| CI has no RLS/e2e job (needs DB secrets; user decision) | Low | CI config | Revisit |
| turbo.json env warning on Vercel | Low | `turbo.json` | Declare env vars |
| Perf measured only boundaries-only | Medium | n/a | Re-measure with data |

## 10. How to run
```bash
pnpm install
pnpm lint && pnpm typecheck && pnpm test
node scripts/check-no-string-sql.mjs
node scripts/check-migration-prefix.mjs
node --test scripts/*.test.mjs
node scripts/check-embed-size.mjs
pnpm supabase migration list --linked
pnpm -F atlas dev                      # localhost:3001
pnpm atlas:load-boundaries
pnpm atlas:load-hpi
pnpm atlas:backfill --source maharera --since 2024-01-01   # only after access is confirmed
pnpm atlas:grant --workspace --plan --operator
```

## 11. Start here (next session)
1. Read `CLAUDE.md`, this file, `docs/specs/atlas-maharera-recon.md`, then `prompts/phase-4-atlas.md`. After the phase completes, the next prompt is `prompts/phase-5-launch.md`.
2. First task: check whether MahaRERA has replied.
   - If it permits access, record that in a reviewed migration (approval note) and flip `MAHARERA_ACCESS_CONFIRMED`.
   - Then finish recon of the search/detail pages and map the normaliser.
   - Run the backfill from 2024-01-01 and curate aliases from `.cache/atlas/unmatched.csv`.
   - Re-run coverage and perf.
   - Load the RBI CSV when the user provides values.
3. Then: user source sign-off, production security e2e, open the PR (draft PR number #10 (draft) https://github.com/Rushilsalian/Noesis/pull/10) and merge.
4. Watch out for: shared Supabase project (only `noesis_` objects); do not circumvent robots.txt or bot challenges; never print env values; `igr_mh` stays blocked until its terms are verified; security-reviewer is mandatory for any migration or RLS change.
