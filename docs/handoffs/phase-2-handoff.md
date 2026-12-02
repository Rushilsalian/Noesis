# Phase 2 handoff — Noesis Embed: core console

- **Date:** 2026-12-02
- **Status:** COMPLETE (exit gate met on per-query latency; PR #4 is a draft and not merged; production not verified)
- **Branch / last commit:** `feat/embed-core` @ `2369383` (46 commits ahead of `main`; draft PR #4 https://github.com/Rushilsalian/Noesis/pull/4)
- **Vercel:** preview https://noesis-eehrc4a15-rushil-salians-projects.vercel.app (built from `74693ed`; `2369383` only adds a lineage viewer resync; behind Vercel Authentication) · production n/a (nothing deployed from `main` for Phase 2)
- **Latest migration applied:** `20261202000300_noesis_demo_data.sql` (dev project `whegskwiqjcllpwkfiro`)

Provenance: items marked "re-run" were run by the handoff-writer on 2026-12-02 at `2369383`. Items marked "orchestrator-reported" were not re-run by the handoff-writer and are not independently verified here.

## 1. Summary
Phase 2 delivered the Embed core: encrypted datasource CRUD with SSRF-guarded connectors and read-only verification, a query engine (Kysely compile-only for postgres/mysql/mssql, field validation, server-side tenant filter, cache, query log), the charts package, a console UI (datasources, dataset editor, dashboard builder, publish), a housekeeping cron, and a multi-tenant demo dataset on Supabase. The exit gate is met with one caveat. Per-query p95 meets the target, but first-chart-on-screen on a cache hit is p95 1567 ms when measured from India, which is marginally over 1.5 s. Both reviews passed after fix rounds. The Phase 1 TestPyPI/PyPI publish is still pending (carried over).

## 2. Exit gate results
| Criterion (from the phase prompt) | Result | Evidence (command → output) |
|---|---|---|
| Datasource → dataset → dashboard with 6 charts, on the Vercel preview | PASS (orchestrator-reported) | Playwright against the final preview, strict, no known-bug flags → 6 passed (3.9 min). Flow: datasource → test (read-only ok) → dataset on `noesis_demo_orders` with tenant column `tenant_id` → dashboard with 6+ charts → tenant switch changes the KPI → publish. `embed-security` also passes. Per spec §12 Q4 the built-in demo datasource satisfies "on Vercel". |
| Compiler tests pass for all three dialects; no string-built SQL (grep check) | PASS (re-run) | `pnpm test` → Test Files 65 passed, 4 skipped (69); Tests 1366 passed, 4 skipped (1370). `node scripts/check-no-string-sql.mjs` → `ok (packages/query-engine/src, apps/web/lib/server, apps/web/app/api)`. |
| Datasource secrets encrypted at rest; read-only check rejects a writable user | PASS (orchestrator-reported for the live check; unit tests re-run within `pnpm test`) | AES-256-GCM with key version in `packages/query-engine/src/secrets`. The e2e flow "test (read-only ok)" passed on the preview. Post-push demo login verified read-only: writes denied with 25006, other noesis tables denied with 42501. The MySQL `execute()` path and the live MSSQL check were not live-tested in the gate (see §9). |
| p95 chart query < 1.5 s cache hit, < 4 s miss on demo data | PASS on per-query p95; first-chart-on-screen hit p95 is marginally over (orchestrator-reported) | See the latency table below. Per-query client p95: 963 ms hit, 1193 ms miss. Server `durationMs` p95: 234 ms hit, 207 ms miss. |
| security-reviewer PASS (query engine, datasources); code-reviewer APPROVE | PASS (orchestrator-reported) | security-reviewer: FAIL at `88e539e`, FAIL at `1da52c1`, PASS at `236dd36`. code-reviewer: REQUEST CHANGES twice, APPROVE at `74693ed`. Migrations security review: FAIL x2, PASS in round 3. |

Other checks re-run at `2369383` on 2026-12-02:
| Command | Result |
|---|---|
| `pnpm typecheck` | 9 of 9 tasks successful (all cached, Turbo FULL TURBO) |
| `pnpm lint` | 9 of 9 tasks successful (all cached) |
| `node scripts/check-migration-prefix.mjs` | 10 files, 0 errors, 3 warnings (`warn-dynamic-identifier` in the Phase 0/1 migrations `20261201000000` line 382, `20261201000300` line 14, `20261201000500` line 60) |
| `node --test "scripts/*.test.mjs"` | 137 tests, 137 pass, 0 fail |
| `pnpm supabase migration list --remote` | Local and remote match for all 10 migrations, `20261201000000` to `20261202000300`; target `whegskwiqjcllpwkfiro` |

CI is green on `2369383` (orchestrator-reported).

### Latency (orchestrator-reported)
Final preview, client in India, preview in syd1, Supabase in ap-southeast-2. 20 loads per scenario, 6 charts each. Times in ms.

| Scenario | First chart p50 / p95 / max | All charts p50 / p95 | /query/chart client (n=120) p50 / p95 / max | Server durationMs p50 / p95 / max | Other |
|---|---|---|---|---|---|
| MISS | 1446 / 2349 / 3853 | 1790 / 2631 | 754 / 1193 / 1982 | n=119: 122 / 207 / 256 | 1 chart in error state, 1 non-200, of 120 |
| HIT | 1356 / 1567 / 1591 | 1653 / 1883 | 701 / 963 / 1141 | 94 / 234 / 354 | 0 errors |
| Cold prime | 1498 | 1864 | | | |

Earlier runs: before the console optimisation, first-chart hit p95 was 3074. With demo pool max 1, first-chart miss p95 was 5488 (the figure in spec §12).

## 3. What was built
| Area | Files / paths | Notes |
|---|---|---|
| Spec and deps | `docs/specs/embed-core.md`, `docs/specs/embed-core-deps.md` | Approved 2026-12-02. Deps pinned exactly: kysely 0.29.9, pg 8.23.1, mysql2 3.24.6, mssql 12.7.14, ipaddr.js 2.5.0, echarts 6.1.0, react-grid-layout 2.3.0, plus types. `next.config.ts` adds `serverExternalPackages` for the drivers. |
| Contracts | `packages/shared` | Embed-core Zod contracts (Dataset, QuerySpec, ChartSpec, Dashboard) |
| Query engine | `packages/query-engine/src/{compiler,validate,tenant,cache,log,run,readonly,connectors,introspect,net,secrets}` | Compile-only Kysely; tenant filter injected server-side; SSRF guard; streaming row caps; pool leases; single-flight `getConnector` |
| Charts | `packages/charts` | ECharts components, themes, INR formatting |
| API routes | `apps/web/app/api/v1/{datasources,datasets,dashboards,query,workspaces}` | Embed routes. `apps/web/app/api/cron/embed-housekeeping` (cache purge, log rollup, secret rotation), scheduled `30 3 * * *` in `apps/web/vercel.json` |
| Console UI | `apps/web` (datasources, dataset editor, dashboard builder, publish) | Tenant picker plus explicit All-tenants toggle (console only) |
| DB | `supabase/migrations/20261202000{100,200,300}_*.sql`, `packages/db` types | Types regenerated after the migrations |
| Tests | `packages/query-engine/test/**`, `tests/rls/src/embed*.test.ts`, `apps/web/e2e/embed-{build-dashboard,security,perf}.e2e.ts`, `scripts/check-no-string-sql.mjs` | Compiler injection suites, RLS tests, latency harness |
| Docs | `TechnicalArchitecture.md` | Updated in `daebe3f` for Phase 2 and Phase 1 lineage routes |

## 4. Database changes
Applied to dev `whegskwiqjcllpwkfiro` with user approval. Object list is from grepping the migrations; RLS details are not re-verified here, so see the migration files and `tests/rls/src/embed.test.ts`.

| Object (`noesis_…`) | Type | RLS / policies |
|---|---|---|
| `noesis_datasource_type` | enum, `demo` value added (`20261202000100`) | n/a |
| `noesis_embed_core` migration (`20261202000200`) | Alters existing embed tables (versioning, `published_spec`, client writes revoked per spec §12). Creates `noesis_query_log_daily`, `noesis_datasources_demo_uniq`, `noesis_charts_dataset_idx`, `noesis_query_cache_datasource_idx`, `noesis_query_log_created_idx`. Creates the `noesis_demo_reader` role | See file. RLS test file covers member, non-member, viewer, composite FK, and that the demo role sees only the two demo tables |
| `noesis_demo_customers`, `noesis_demo_orders` (`20261202000300`) | tables, index `noesis_demo_orders_tenant_date_idx` | Server-only. Post-push (orchestrator-reported): 1,500 customers, 60,000 orders, 3 tenants, role connection limit 3, no CREATE on public, anon cannot read |
| `noesis_demo_reader` | Login role (Rule 3 exception, user-approved) | Password set via a locally generated SCRAM verifier; the file was deleted afterwards |

## 5. Decisions made
| Decision | Why | Alternatives rejected |
|---|---|---|
| Q1: create `noesis_demo_reader` with a narrow checker allow-list | Least privilege for the demo source | Connecting with the `postgres` pooler URL plus read-only transactions |
| Q2: tenant picker plus explicit All-tenants toggle, console only | Safe default with a deliberate override for members | Always requiring one tenant |
| Q3: custom-SQL datasets deferred to Phase 3.x | Parser dialect coverage and review needed | Build now |
| Q4: built-in demo datasource satisfies "on Vercel" | Vercel cannot reach a laptop MSSQL | External cloud DB (optional extra evidence) |
| Accept the leaked-demo-password residual risk (spec §12) | User decision; controls are `BEGIN READ ONLY`, per-transaction `statement_timeout`, SCRAM verifier, URL only in Vercel env | n/a |
| Keep demo role at `connection limit 3` (pool max 1 per instance) | User decision | Raising the limit |
| Gate latency judged on per-query p95 | User decision (spec §12) | First-chart-on-screen |

## 6. Deviations from spec or architecture
| Deviation | Reason | Doc updated? |
|---|---|---|
| Cluster-level role `noesis_demo_reader` created (Rule 3 exception) | Q1 approval | Spec §12; checker allow-list narrowed |
| MSSQL has no read-only transaction; relies on the verified read-only user | Engine limitation (spec §12, Rule 7) | Spec §12 |
| First-chart-on-screen hit p95 is 1567 ms from India (above 1.5 s) | Network RTT plus a 6-chart waterfall; per-query p95 meets the target | This file |
| Rate limits are in-memory, not DB-backed | A DB-backed limiter needs a migration | This file |

## 7. Tests and reviews
- Unit (re-run): `pnpm test` → 65 files passed, 4 skipped; 1366 tests passed, 4 skipped. `node --test "scripts/*.test.mjs"` → 137/137 pass.
- Static (re-run): `pnpm typecheck` and `pnpm lint` → 9/9 successful (cached); `check-no-string-sql` ok; `check-migration-prefix` 0 errors.
- E2E (orchestrator-reported): final preview, strict, 6 passed (3.9 min), including `embed-security`. Local e2e is unreliable from this network (about 420 ms RTT to Sydney).
- RLS / security tests: `tests/rls/src/embed.test.ts` (runs locally per the Phase 0 decision). Not re-run by the handoff-writer. Counts are included in the `pnpm test` total only if not skipped, which was not checked.
- code-reviewer: APPROVE at `74693ed` (after REQUEST CHANGES twice). Remaining nits: the "deleted mid-flight" test is weaker than its name; the stale reload can paint for 1 frame; `updated` counts requested items.
- security-reviewer: PASS at `236dd36` (after FAIL at `88e539e`: MSSQL redirect SSRF, demo TLS, row cap, MSSQL deny-list and others; FAIL at `1da52c1`: MySQL client-side interpolation GBK breakout). Residual LOWs: in-memory rate limits; MySQL `execute()` path not live-tested; MSSQL check may time out on large DBs; dashboard existence oracle via a 500. Migrations: FAIL x2, PASS in round 3 (checker hardened for role grants, dynamic SQL, set_config, `format %s`).
- Bugs found and fixed this phase: demo read-only probe inconclusive (25006), fixed with `BEGIN READ WRITE`; concurrent cold `getConnector` calls closed each other's pools, fixed with single-flight; tenant picker dead on an empty dashboard; several version races.

## 8. Environment variables
Names only (orchestrator-reported).
- `NOESIS_ENCRYPTION_KEY`, `NOESIS_TENANT_HASH_SECRET`, `NOESIS_DEMO_DATABASE_URL`: sensitive. Vercel `noesis-web` Production and Preview, and `apps/web/.env.local`.
- `NOESIS_DEMO_DATABASE_CA_PEM`: Supabase Root 2021 CA, non-sensitive. Vercel Production and Preview, and local. The source file `prod-ca-2021.crt` is in the repo root, git-ignored via `*.crt`.
- `NOESIS_ENCRYPTION_KEY_PREVIOUS`: rotation only, not set.
- `NOESIS_ALLOW_PRIVATE_DATASOURCES`: local only.
- Test flags: `NOESIS_LIVE_MSSQL_TEST`, `NOESIS_PERF`, `NOESIS_LIVE`, `PERF_N`.

## 9. Open issues and known bugs
| Issue | Severity | Location | Suggested fix |
|---|---|---|---|
| Rate limiter is in-memory (per instance) | LOW | `apps/web/lib/server`, `packages/query-engine/src` | DB-backed limiter via a new migration |
| MySQL `execute()` path has no live test | LOW | `packages/query-engine/src/connectors` | Add a live MySQL test behind a flag |
| Demo connection limit 3 can cause rare miss errors under load (1 of 120 on the miss run) | LOW | `noesis_demo_reader` role; demo pool in `packages/query-engine/src/connectors` | Retry or raise the limit (needs user decision) |
| First-chart hit p95 about 1.57 s from India | LOW | `apps/web` dashboard pages | Reduce the waterfall; consider batching chart queries |
| Binary collation for string tenants on MySQL/MSSQL | MED (for Phase 3) | `packages/query-engine/src/tenant` | Consider in Phase 3 |
| MSSQL read-only check may time out on large DBs; two MSSQL `QUOTED_IDENTIFIER` notes | LOW | `packages/query-engine/src/readonly`, `connectors` | Follow up as noted by security-reviewer |
| Dashboard existence oracle via a 500 | LOW | `apps/web/app/api/v1/dashboards` | Return a uniform error |
| Review nits (three, see §7) | LOW | `apps/web` console tests and dashboard reload | Tighten the test; guard stale reload |
| TestPyPI/PyPI publish pending (Phase 1) | MED | GitHub Actions run 46705505887 | Register the pending publisher, then `gh run rerun 46705505887 --failed` |
| `turbo-ignore` skipped web previews when HEAD^1 had no web changes; `vercel redeploy` was used once | LOW | Vercel project config for `noesis-web` | Review the ignored-build-step command |
| Stale worktrees | LOW | `.claude/worktrees/` | Remove with `git worktree remove` |
| 3 `warn-dynamic-identifier` warnings from the checker | INFO | Phase 0/1 migrations listed in §2 | Review if desired |

## 10. How to run
```bash
pnpm install
pnpm typecheck && pnpm lint && pnpm test
node scripts/check-no-string-sql.mjs
node scripts/check-migration-prefix.mjs
node --test "scripts/*.test.mjs"
pnpm supabase migration list --remote        # read-only
pnpm -F web dev                              # console at localhost:3000 (needs apps/web/.env.local)
pnpm test:e2e                                # Playwright; prefer running against the preview from a low-latency network
```

## 11. Start here (next session)
1. Read `CLAUDE.md`, this file, then `prompts/phase-3-embed-sdk.md`.
2. First tasks: the user reviews and squash-merges PR #4 (CI green, both reviews passed). Then verify production: deploy from `main`, check that the env vars in §8 are present, and run a smoke test of the demo datasource flow. Production has not been verified.
3. Watch out for:
   - The Phase 3 embed SDK must take the tenant filter only from a verified embed token. See binary collation for string tenants (§9).
   - The demo role is limited to 3 connections; do not load-test it hard.
   - Vercel previews can be skipped by `turbo-ignore`; use `vercel redeploy` if needed.
   - Never run `supabase config push` (the shared auth config belongs to another product). Never print env values.
   - The Phase 1 PyPI publish is still pending.
   - Custom-SQL datasets are deferred to Phase 3.x.
