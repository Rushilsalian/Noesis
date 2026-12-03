# Phase 3 handoff — Noesis Embed: SDK and tenant isolation

- **Date:** 2026-12-03
- **Status:** COMPLETE (with user-accepted deviations, see §6)
- **Branch / last commit:** `main` @ `bc2c83d` (PRs #5, #6, #7 merged)
- **Vercel:** preview n/a (work merged to `main`) · production https://noesis-nextjs-host.vercel.app (project `noesis-nextjs-host`, root `examples/nextjs-host`, functions syd1, git-connected). Console project `noesis-web` is also deployed from `main` (URL not re-checked here).
- **Latest migration applied:** `20261202000500_noesis_rate_limits.sql` (project `whegskwiqjcllpwkfiro`, which is also production per the Phase 0 decision)

Provenance: "re-run" means the handoff-writer ran it on 2026-12-03 at `bc2c83d`. "orchestrator-reported" means it was not re-run here and is not independently verified.

## 1. Summary
Phase 3 delivered the embed surface. It covers API keys and allowed origins, embed token minting and verification, embed dashboard and query routes, a durable Postgres rate limiter, tenant-predicate hardening, the `noesis-embed` SDK (React and web component), an example host app on Vercel, docs pages, and a security suite. The SDK is published to npm as `noesis-embed@0.1.0`. The exit gate is met. Two items carry user-accepted deviations: first chart under 1.5 s was accepted on measurements, and the security e2e against production is run only once a full phase is complete, as the last step before its merge to main (user decision).

## 2. Exit gate results
| Criterion (from the phase prompt) | Result | Evidence (command → output) |
|---|---|---|
| Example host app on Vercel shows tenant A and tenant B different data from the same dashboard | PASS (orchestrator-reported) | https://noesis-nextjs-host.vercel.app. `examples/nextjs-host/e2e/tenants.e2e.ts` 2/2 passed against production. Local evidence: Acme Revenue ₹30,51,60,980 / Orders 20,000 / Units 71,430 vs Globex ₹21,65,14,490 / 18,000 / 64,178. |
| All security tests pass; zero cross-tenant leaks | PASS for unit, route, RLS and live-MSSQL suites (orchestrator-reported); production security e2e DEFERRED | `pnpm test` (re-run) → 86 files passed, 4 skipped; 1854 tests passed, 20 skipped. Orchestrator-reported: qa suite 1849 passed including live MSSQL collation tests (local SQL Server, `#temp` only); RLS 153/153 against dev. The skipped tests include the MySQL live tests. User decision 2026-12-03: `apps/web/e2e/embed-sdk-security.e2e.ts` against production runs only once a full phase is complete, as the last step before its merge to main (user wording 2026-12-03). Not run. |
| SDK < 150 KB gzipped excluding ECharts | PASS (re-run) | `node scripts/check-embed-size.mjs` → `index.js: 72.7 KB / 150.0 KB`, `react.js: 12.7 KB / 40.0 KB`, `check-embed-size: ok`. Info only: IIFE 276.7 KB gzip (not gated); ECharts lazy chunk 200.2 KB gzip (not gated). |
| First chart < 1.5 s cached | ACCEPTED by user (2026-12-03), not met on every percentile (orchestrator-reported) | Measured from India (about 420 ms RTT to syd1). Before PR #6: p50 1660 / p95 2189 ms. After PR #6: p50 1380 / p95 3045 (n=20); p50 1348 / p95 5482 (n=30); breakdown run p50 about 1350, max 1865 (n=30). Breakdown: page 420–660 ms (includes server-side mint), SDK startup 250–500 ms, dashboard GET 660–920 ms; the KPI paints from the prefetched cache. Intermittent tails are probably cold starts (unconfirmed). |
| 2 design partners embedded in staging or production (I confirm) | PASS (user-confirmed 2026-12-03) | Confirmed by the user in conversation. No partner data is recorded here. |
| security-reviewer PASS; code-reviewer APPROVE | PASS (orchestrator-reported) | See §7. |

Other checks (re-run at `bc2c83d`, 2026-12-03):
| Command | Result |
|---|---|
| `pnpm typecheck` | 11 of 11 tasks successful (cached) |
| `pnpm lint` | 11 of 11 tasks successful (cached) |
| `pnpm test` | Test Files 86 passed, 4 skipped (90); Tests 1854 passed, 20 skipped (1874) |
| `node scripts/check-no-string-sql.mjs` | `ok (packages/query-engine/src, apps/web/lib/server, apps/web/app/api)` |
| `node scripts/check-migration-prefix.mjs` | 12 files, 0 errors, 3 warnings (the same three `warn-dynamic-identifier` entries in Phase 0/1 migrations) |
| `node --test scripts/*.test.mjs` | 142 tests, 142 pass, 0 fail |
| `node scripts/check-embed-size.mjs` | ok (see gate) |
| `pnpm supabase migration list --remote` | Local and remote match for all 12 migrations, `20261201000000` to `20261202000500`; target `whegskwiqjcllpwkfiro` |
| `gh pr view 5/6/7` | All MERGED: #5 `0629151` (2026-12-02T17:59Z), #6 `167e825` (2026-12-03T04:34Z), #7 `bc2c83d` (2026-12-03T05:01Z) |
| `gh run view 46934014601 / 46938259475 / 47038842627` | All completed, success. 46934014601 → head `9840b5a` (`feat/embed-sdk`); 46938259475 → head `8c6a733` (`fix/embed-perf-e2e`); 47038842627 → head `cf80260` (`chore/sdk-name-noesis-embed`). All events are `workflow_dispatch`. |
| `npm view noesis-embed@0.1.0` | version 0.1.0, license Apache-2.0, dist-tags latest = 0.1.0, unpackedSize 1723997, shasum `f648e4eeeaae8e7b62353013fdeed5e6a7b922d0` |

The `pull_request` event did not trigger CI, so each run was started with `gh workflow run CI --ref <branch>`.

## 3. What was built
| Area | Files / paths | Notes |
|---|---|---|
| Specs | `docs/specs/embed-sdk.md`, `docs/specs/embed-sdk-deps.md` | Spec §12 defaults accepted by the user |
| API keys and origins | Routes under `apps/web/app/api/v1`; console page `/app/<slug>/settings/embed` | Owner/admin only (orchestrator-reported) |
| Embed tokens | `POST /api/v1/embed-tokens` | HS256 via `jose`, lifetime ≤ 15 min, aud = dashboard. Server-to-server only: rejects requests carrying `Origin` or `Sec-Fetch-Site`. Oversized token → 400. |
| Embed read routes | `GET /api/v1/embed/dashboards/:id`, `POST /api/v1/embed/query` | Dashboard GET does a cache-only prefetch and returns a grain hint. Query accepts `chartId` / `filter_options` only. |
| Rate limiter | `20261202000500_noesis_rate_limits.sql` plus server code | Durable Postgres. jti 300/min hard; tenant 1200/min hard; API key soft with a 30000/min hard ceiling. Checks run narrow to wide, sequentially, stopping on the first deny. Fails closed with 429. |
| Tenant predicates | `packages/query-engine/src/tenant` | Exact-match on pg/mysql/mssql, including MySQL integer and uuid binary terms. Declared vs real tenant type is checked at save, publish and datasource test. An empty fixed multi_select compiles to `1=0`. |
| Phase 2 carry-overs fixed | dashboards route; limiters | Dashboard existence oracle → uniform 404; in-memory limiters replaced |
| SDK | `packages/embed-sdk` (npm `noesis-embed`) | React entry `noesis-embed/react` and `<noesis-dashboard>` web component, Shadow DOM, theme validation, INR formatting, grain labels, token refresh, error codes typed against `ApiErrorCode`, limiter cap 6 |
| Example host | `examples/nextjs-host` | Mints the first token during server render. E2E: `examples/nextjs-host/e2e/tenants.e2e.ts` |
| Docs | `/docs/embed/{quickstart,security,theming,api}` in `apps/web` | |
| Tests and CI | `apps/web/e2e/embed-sdk-security.e2e.ts`, RLS suite, `scripts/check-embed-size.mjs`, CI workflow | Security suite, RLS suite and size gate run in CI. turbo `typecheck` and `lint` now depend on `^build`. |
| DB types | `packages/db` | Regenerated after the migrations (orchestrator-reported) |
| Provisioned demo data (user-authorised, via the local console API as the user's account) | Workspace "Noesis Demo" `55d3a387-c523-42f3-89a8-81625be33ae5`; demo datasource; embeddable dataset Orders (`tenant_id`, string); published dashboard "Sales overview" `22ddb2ed-9158-4fe4-95ac-ad2c43e3b64b` (6 charts and a Region filter); one API key; allowed origins `http://localhost:3002` and `https://noesis-nextjs-host.vercel.app` | Orchestrator-reported |

## 4. Database changes
Applied to `whegskwiqjcllpwkfiro` with user approval. Object-level detail was not re-verified here, so see the files and the RLS suite.

| Object (`noesis_…`) | Type | RLS / policies |
|---|---|---|
| `20261202000400_noesis_embed_sdk.sql` | Migration: API keys, allowed origins, embed-SDK schema | See the file. RLS suite 153/153 against dev (orchestrator-reported). |
| `20261202000500_noesis_rate_limits.sql` | Migration: durable rate-limit table and RPC (`noesis_rate_limit_hit`) | See the file. Service-side only per spec. |

Security-reviewer history for the migrations: FAIL (2 CRITICAL: `pg_catalog.extract` syntax, multi-arg `unnest`), PASS in round 2, PASS in round 3 after LOWs (orchestrator-reported).

## 5. Decisions made
| Decision | Why | Alternatives rejected |
|---|---|---|
| All spec §12 defaults accepted | User decision | n/a |
| Per-key limit is soft with a 30000/min ceiling | User decision | Hard per-key limit |
| Fail-closed limiter returns 429 | User accepted 429 over 503 | 503 |
| Oversized mint token → 400 | User decision | n/a |
| SDK licence Apache-2.0 | User decision | n/a |
| Package name `noesis-embed` (unscoped) | The `@noesis` npm scope belongs to an unrelated user | `@noesis/embed` |
| Verify locally, then merge | User decision | n/a |
| First-chart perf accepted as measured | User decision 2026-12-03 | Further optimisation |
| Security e2e only once a full phase is complete, before its merge to main | User decision 2026-12-03 | Run now |
| MySQL live tests on hold until the product is fully developed | User decision | Run now |
| Key rotation deferred until development is finished | User decision | Rotate now |

## 6. Deviations from spec or architecture
| Deviation | Reason | Doc updated? |
|---|---|---|
| SDK package is `noesis-embed`, not `@noesis/embed` | npm scope owned by someone else | Yes: spec Q2 note, docs, example, TA and `CLAUDE.md` updated in PR #7; `prompts/phase-3-embed-sdk.md` intentionally keeps the original wording |
| First chart < 1.5 s cached not met at all percentiles | Network RTT from India plus intermittent tails (probably cold starts, unconfirmed). User accepted. | This file |
| Security e2e against production not run | User decision to run once a full phase is complete, before its merge to main | This file |
| MySQL live tests written but skipped | No local MySQL; user put them on hold | This file |
| Per-key `embed.key_soft_limit` alert (3000/min) not implemented | `noesis_rate_limit_hit` would need a migration to return counts | This file |
| Embed auth uses 3 sequential DB round trips | Narrow→wide stop-on-deny design | This file |

## 7. Tests and reviews
- Unit (re-run): `pnpm test` → 86 files passed, 4 skipped; 1854 passed, 20 skipped. Orchestrator reported 1849 passed in the qa suite; the difference is not reconciled here.
- Script tests (re-run): `node --test scripts/*.test.mjs` → 142/142.
- E2E (orchestrator-reported): `examples/nextjs-host/e2e/tenants.e2e.ts` 2/2 against production. Security e2e not run (deferred).
- RLS / security tests: RLS 153/153 against dev (orchestrator-reported); live MSSQL collation tests ran against local SQL Server using `#temp` only (orchestrator-reported); MySQL live tests skipped.
- security-reviewer (orchestrator-reported): migrations FAIL → PASS round 2 → PASS round 3. Server code FAIL (HIGH: single-token cross-tenant rate-limit DoS; MED: empty fixed filter fails open; MED: tenant type gaps) → PASS round 2, follow-ups R2–R4 fixed.
- code-reviewer (orchestrator-reported): REQUEST CHANGES (B1: mint rejected Node fetch's `sec-fetch-mode`; B2: CI typecheck ran before build) → APPROVE round 2.

## 8. Environment variables
Names only.
- `noesis-web` Production and Preview: `NOESIS_EMBED_SIGNING_KEY`, `NOESIS_RATE_LIMIT_IP_SECRET` (new this phase), `NOESIS_TENANT_HASH_SECRET` (pre-existing). Local `apps/web/.env.local` holds its own pair (orchestrator-reported).
- `noesis-nextjs-host` Production: `NOESIS_BASE_URL`, `NOESIS_API_KEY` (sensitive), `NOESIS_DASHBOARD_ID`, `DEMO_SESSION_SECRET` (sensitive). Local: `examples/nextjs-host/.env.local` (git-ignored).
- Phase 2 variables are unchanged (see `phase-2-handoff.md` §8).

## 9. Open issues and known bugs
| Issue | Severity | Location | Suggested fix |
|---|---|---|---|
| Key soft-limit alert (`embed.key_soft_limit`, 3000/min) not implemented | LOW | `supabase/migrations/20261202000500_noesis_rate_limits.sql`; limiter code in `apps/web/lib/server` | New migration so `noesis_rate_limit_hit` returns counts |
| Embed auth takes 3 sequential DB round trips | LOW | `apps/web/lib/server` (rate-limit calls) | Optional single stop-on-deny RPC |
| Security e2e against production not yet run | MED | `apps/web/e2e/embed-sdk-security.e2e.ts` | Run once a full phase is complete, as the last step before its merge to main (user wording 2026-12-03) |
| MySQL live tests skipped | LOW | `packages/query-engine/test` | Run against a MySQL instance when the product is fully developed |
| First-chart perf measured only from India; tails unconfirmed | LOW | `examples/nextjs-host`, `apps/web/app/api/v1/embed` | Re-measure from a client near syd1; check cold starts |
| Demo API key (prefix `nk_z3ogISs7`) and the new secrets need rotation | MED | Vercel env, local `.env.local` | User will rotate later |
| Placeholder `0.0.0-stage` exists on npm | LOW | npm package `noesis-embed` | Optional `npm deprecate` |
| No release workflow or Trusted Publisher | LOW | `.github/workflows` (`release-embed.yml` not created) | Consider npm Trusted Publisher (GitHub Actions OIDC) |
| Vercel CLI `vercel deploy` hits the free-plan 5000-file limit | LOW | n/a | Deploy via git: `MSYS_NO_PATHCONV=1 vercel api /v13/deployments -X POST` with `gitSource` repoId 1478767678 |
| `vercel link` at the repo root edits `.gitignore` and the root `.env.local` | LOW | repo root | Revert after linking |
| `turbo-ignore` skips previews | LOW | Vercel project config | Review the ignored-build-step command |
| Leftover E2E workspace "E2E f49e1eee security" in the DB | LOW | `noesis_workspaces` (dev/production DB) | Delete it |
| Dev server creates untracked `AGENTS.md` files | LOW | `apps/web/AGENTS.md`, `examples/nextjs-host/AGENTS.md` (untracked, do not commit) | Gitignore or set `agentRules: false` |
| `NPM.jpg` untracked in the repo root | INFO | `NPM.jpg` | Delete or ignore; do not commit |
| Stale worktrees: `git worktree list` shows 16 under `.claude/worktrees/` (`p3-a`, `p3-aui`, `p3-b`, `p3-b2`, `p3-c`, `p3-c2`, `p3-d`, `p3-d2`, `p3-db`, `p3-e`, `p3-f1`, `p3-f2`, `p3-f3`, `p3-f4`, `p3-qa`, `p3-w0`). The directory `agent-a8c11f6bdfcee6f1e` is still there but is not a registered worktree. | LOW | `.claude/worktrees/` | `git worktree remove` each, delete the leftover folder, then delete the `p3/*` branches |
| Phase 1 TestPyPI/PyPI publish still pending (nothing found to the contrary) | MED | GitHub Actions run 46705505887 | Register the pending publisher, then `gh run rerun 46705505887 --failed` |
| 3 `warn-dynamic-identifier` warnings from the migration checker | INFO | Phase 0/1 migrations | Review if desired |

## 10. How to run
```bash
pnpm install
pnpm typecheck && pnpm lint && pnpm test
node scripts/check-no-string-sql.mjs
node scripts/check-migration-prefix.mjs
node --test scripts/*.test.mjs
node scripts/check-embed-size.mjs
pnpm supabase migration list --remote         # read-only
npm view noesis-embed@0.1.0
pnpm -F web dev                               # console at localhost:3000 (needs apps/web/.env.local)
pnpm -F nextjs-host-example dev               # example host (port 3002, needs examples/nextjs-host/.env.local)
```
The example host package name `nextjs-host-example` is taken from the turbo task output; the exact dev port and script were not re-checked.

## 11. Start here (next session)
1. Read `CLAUDE.md`, this file, then `prompts/phase-4-atlas.md`.
2. First task: follow `prompts/phase-4-atlas.md`. Before starting, the user may want the cleanups in §9 (worktrees, leftover E2E workspace, `AGENTS.md` files). Do not commit the untracked `AGENTS.md` files or `NPM.jpg`.
3. Watch out for:
   - The production security e2e (`apps/web/e2e/embed-sdk-security.e2e.ts`) is owed once a full phase is complete, as the last step before its merge to main (user wording 2026-12-03).
   - `whegskwiqjcllpwkfiro` is both dev and production. Never run `supabase config push` (shared auth config) and never print env values.
   - Atlas ingests no source without its licence recorded in `noesis_atlas_sources` (rule 9).
   - Vercel deploys: use the git-based path in §9; `turbo-ignore` can skip previews.
   - The Phase 1 PyPI publish is still pending.
   - CI does not run on `pull_request`; start it with `gh workflow run CI --ref <branch>`.
   - Deferred by the user: key rotation, MySQL live tests, key soft-limit alert.
