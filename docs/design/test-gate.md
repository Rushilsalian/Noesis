# Phase 4.5 step 6: test gate

Branch `feat/ui-redesign`, measured from `acd8304` (HEAD moved to `4577fa5` during the run by later
commits; the unit/script suites ran before that). No production code or e2e assertion was changed.
Servers: web `:3010`, atlas `:3011`, main-site `:3012` (production builds), dev Supabase test project.

## Static and unit suites

| Command | Result |
|---|---|
| `pnpm lint` | 13/13 tasks ok (turbo cache hit, FULL TURBO) |
| `pnpm typecheck` | 13/13 tasks ok (turbo cache hit) |
| `pnpm test` (vitest) | 112 files passed, 4 skipped; 2179 tests passed, 20 skipped, 0 failed |
| `node --test scripts/*.test.mjs` | 160 pass, 0 fail |
| `cd tools/lineage-cli && uv run pytest` | 219 passed, 2 deselected |

## E2E (`PLAYWRIGHT_BASE_URL=http://localhost:3010 ATLAS_BASE_URL=http://localhost:3011`)

Web, first full run: 15 passed, 3 failed, 11 skipped, 11 did not run (serial dependants of failures).

| Spec | Result |
|---|---|
| web `atlas.e2e.ts` | 2 pass |
| web `console.e2e.ts` | 2 pass |
| web `embed-build-dashboard.e2e.ts` | 1 FAIL (see A) |
| web `embed-perf.e2e.ts` | 1 pass (7.7 min) |
| web `embed-sdk-perf.e2e.ts` | 1 skip (needs NOESIS_EMBED_E2E=1 and NOESIS_NEXTJS_HOST_URL) |
| web `embed-sdk-security.e2e.ts` | 10 skip (needs NOESIS_EMBED_E2E=1 and a non-local base URL) |
| web `embed-security.e2e.ts` | 4 pass |
| web `foundation.e2e.ts` | 2 pass |
| web `lineage-login.e2e.ts` | 1 FAIL (500), 2 did not run; after env fix 3/3 pass |
| web `lineage-share.e2e.ts` | 1 FAIL (500), 10 did not run; after env fix 10/10 pass |
| web `lineage-viewer.e2e.ts` | 3 pass |
| web `perf.e2e.ts` | 1 pass (workspace-create median 1069 ms; assertion only under PERF_ASSERT=1) |
| main-site `marketing.e2e.ts` (`:3012`) | 24 pass |
| atlas `atlas.e2e.ts` (`:3011`) | 2 pass, 5 skip (no Atlas data loaded on the dev project) |
| atlas `atlas-perf.e2e.ts` | 1 skip (needs BASE_URL preview and Atlas data) |
| `examples/nextjs-host` `tenants.e2e.ts` | not run: needs a running host (`NOESIS_NEXTJS_HOST_URL`) wired to a published dashboard; no local host is provisioned |

The skipped specs were skipped by their own prerequisite guards, not by this gate. The deployed-preview
runs (SDK security/perf, Atlas data, Lighthouse) remain for the Vercel previews.

## A. `embed-build-dashboard`: environment, not a redesign regression

- Fails on the baseline build `279358a` as well (temporary worktree, port 3050): "Revenue by region ...
  error: Could not connect to the datasource" at line 192. On the redesign build it failed at line 241
  (all-tenants charts) with the same message. W3 saw lines 227/234 on the redesign. The failing line moves
  from run to run, which indicates flakiness rather than a deterministic UI break.
- Server log (both builds): `event":"query"` lines with `errorCode":"datasource_unreachable"`,
  `latencyMs` about 5900, interleaved with successful queries from the same run.
- Cause: `packages/query-engine/src/connectors/postgres.ts` sets `connectionTimeoutMillis: 5_000`. From this
  machine, connecting to the demo pooler (`aws-1-ap-southeast-2.pooler.supabase.com:6543`) plus one
  `select 1` takes 2.9 to 4.3 s sequentially (12 samples: 3748 4303 3022 2947 3153 2987 3109 3041 3097 3158
  3114 3160 ms). Seven charts connect at once, so some exceed 5 s and map to `datasource_unreachable`.
  A direct 8/16/30 parallel connect probe succeeded with a 15 s timeout, confirming credentials and the
  database are fine. Classification: environment (high latency to the Sydney pooler from this dev box).
- The KPI-label-not-changing symptom reported by W3 is consistent with a KPI query erroring on the switch.
  No change made. Suggested follow-up (product, out of scope here): make the connect timeout configurable or
  retry a connect timeout once (the retry currently covers ECONN*/ETIMEDOUT codes only).

## B. `lineage-login` / `lineage-share`: environment (missing secret), not a redesign regression

- Reproduced: `POST /api/v1/cli/device` returns 500 `{"error":{"code":"internal"...}}`.
- The 3010 server log only has `{"route":"POST /api/v1/cli/device","event":"unhandled"}` (the handler logs
  no class or message). Source: `apps/web/lib/server/lineage/devices.ts` `hashIp()` throws
  `IP_HASH_SECRET is not set` whenever `NODE_ENV=production` (which `next start` is) and the variable is
  unset. `IP_HASH_SECRET` is absent from the root `.env.local` and `apps/web/.env.local`.
- Baseline build `279358a` on `:3050` returns the same 500 (and `git diff 279358a HEAD -- apps/web/lib/server apps/web/app/api` is empty).
- Proof: restarting the 3010 server with a throwaway 48-hex-char `IP_HASH_SECRET` gives 201, and
  `lineage-login` 3/3 plus `lineage-share` 10/10 pass (13 passed, 4.4 min). Redesigned approval page selectors work.
- To run these locally add `IP_HASH_SECRET` (32+ chars) to `apps/web/.env.local` or the web server env.
  The 3010 server is currently running with the throwaway secret (it was restarted by this gate).

## Data cleanup

Read-only counts via service role on the test project after the runs: `noesis_workspaces` 4
(`bcspl`, `design-qa`, `noesis-demo`, `e2e-<id>-sec`), `noesis_cli_tokens` 0, `noesis_lineage_reports` 0.
`e2e-<id>-sec` was created 2026-12-02, so it predates this gate (not created by these runs); left untouched.
The baseline worktree `D:\Rushil\noesis-qa-base` and the `:3050` server were removed.
