# Phase 4.5 handoff — UI redesign of all Noesis sites

- **Date:** 2026-12-04
- **Status:** PARTIAL (IN REVIEW): implementation, audits, tests and code review done; user preview approval, pre-merge e2e on previews and PR/merge to main are outstanding
- **Branch / last commit:** `feat/ui-redesign` @ `46f6609` and later (pushed; not merged; no PR yet). Previews rebuilt from `46f6609`, all four Ready (verified via the deployments API, `githubCommitSha`). **The user will review the previews and merge to main themselves (2026-12-04).**
- **Vercel:** preview (Vercel Authentication, branch aliases; orchestrator-reported):
  - site `https://noesis-site-git-feat-ui-redesign-rushil-salians-projects.vercel.app`
  - web `https://noesis-web-git-feat-ui-redesign-rushil-salians-projects.vercel.app`
  - atlas `https://noesis-atlas-git-feat-ui-redesign-rushil-salians-projects.vercel.app`
  - nextjs-host `https://noesis-nextjs-host-git-feat-ui-redesign-rushil-salians-projects.vercel.app`
  - `vercel ls` at write time: newest web and atlas preview deployments are **Canceled** (turbo-ignore skip, 9 s); newest Ready web/atlas previews are `noesis-ati92nnau-…` and `noesis-atlas-pgel8ga9y-…` (6 min old, commit not verified). Re-deploy with a `[vercel deploy]` commit message if the branch alias is stale.
  - production: unchanged from before this phase (https://noesis-site.vercel.app, https://noesis-web-six.vercel.app, https://noesis-atlas-peach.vercel.app, https://noesis-nextjs-host.vercel.app); nothing deployed to production in this phase
- **Latest migration applied:** `20261204000100_noesis_atlas_q7_allowlist.sql` (newest file in `supabase/migrations`; no migration added in this phase)

## 1. Summary
One shared design system (`packages/ui`, direction "Schematic") now drives the marketing site, Lineage viewer and render HTML, Embed console and docs, Atlas, the example host and the Embed SDK default theme, without API, DB or auth changes. Local gates, unit suites, local e2e and code review (APPROVE, conditional) are done. The exit gate is **not** fully met: the user has not approved the previews, the preview-only e2e specs have not run, and nothing is merged.

## 2. Exit gate results
| Criterion (from the phase prompt) | Result | Evidence (command → output) |
|---|---|---|
| Inventory covers every Vercel project and route (cross-checked with `vercel project ls`) | PASS | `docs/design/inventory.md` lists 4 projects (`noesis-site`, `noesis-web`, `noesis-atlas`, `noesis-nextjs-host`) from `vercel project ls --all`, all App Router routes, non-app surfaces. `vercel ls` for all four re-run today and matches. |
| Direction chosen by user and recorded | PASS (delegated) | User delegated the pick ("do according to you"); recorded in `docs/design/direction.md` (commit `c6c0dc5`) and spec (`bc737fc`, `df2fd01`). Orchestrator-reported. |
| All apps use `packages/ui` tokens; no hard-coded hex in `apps/*` outside token files | PASS | `node scripts/check-no-hex.mjs` → `check-no-hex: 0 finding(s)`; `node scripts/gen-ui-tokens.mjs --check` → `tokens.css is up to date`; enforced in CI by `013aeff` |
| After-audit meets visual-qa targets on all P1/P2 routes | PARTIAL | `docs/design/audit-after.md`: console 0, overflow 0, axe serious/critical 0, Lighthouse a11y/BP 100 on 17 P1 routes, CLS ok. FAIL: `/app/design-qa/datasources` LCP 3432 ms (> 2.5 s); `/map` TTFB-bound, LCP unreliable locally (2480 ms median in final run, 2688 and 7672 in other sets); `/map` TBT 1216 ms under software GL. Detail routes (`datasources/[id]` etc.) not measured. Local only, no production metrics. |
| All tests green | PARTIAL | `pnpm lint` → 13/13 ok (cached); `pnpm typecheck` → 13/13 ok (cached). From `docs/design/test-gate.md` (not re-run by me): vitest 2179 passed, 20 skipped, 0 failed; `node --test scripts/*.test.mjs` 160 pass; pytest 219 passed. Local e2e: see section 7. Preview-only specs NOT RUN. |
| code-reviewer APPROVE | PASS (conditional) | First verdict REQUEST CHANGES, fixed in `16a2ab3`, `4577fa5`; re-review APPROVE conditional on pre-merge e2e on previews (orchestrator-reported). |
| User approves each app's preview before merge | NOT RUN | Awaiting user. |
| Other gates run by me | PASS | `node scripts/check-embed-size.mjs` → `check-embed-size: ok` (IIFE 278.4 KB gzip, not gated); `node scripts/sync-lineage-viewer.mjs --check` → `lineage viewer is up to date (504bf750…)` |

## 3. What was built
| Area | Files / paths | Notes |
|---|---|---|
| Design system | `packages/ui` (tokens in `src/tokens/tokens.ts`, generated `src/styles/tokens.css`) | shadcn components via CLI 4.24.0 (shadcn MCP timed out), layout primitives, light and dark; deps in `docs/design/dependencies.md` |
| Charts | `packages/charts/src/theme.ts` | themes built from `@noesis/ui` tokens |
| Embed SDK | `packages/embed-sdk/src/core/styles.ts` | Schematic neutrals, system fonts, separate `--noesis-input`; 0.1.0 overrides still win; new defaults and `theme-defaults` subpath unpublished |
| Marketing site | `apps/main-site` | Newsreader display, live SSR visuals, CSS motion (off under reduced motion), dark hero band; pricing = tiers without prices; robots stays Disallow |
| Lineage | `packages/lineage-viewer`, `tools/lineage-cli/src/noesis_lineage/viewer` | viewer and render HTML; synced standalone bundle |
| Console and docs | `apps/web` | app shell, console pages, embed docs layout with copy buttons and on-this-page; `/design-preview` routes removed (`3c1a378`) |
| Atlas | `apps/atlas` | Schematic UI, Cartograph warm basemap, empty states; map container zero-height bug fixed (map had never been visible) |
| Example host | `examples/nextjs-host` | fictional SaaS with `brand.css` overrides |
| CI scripts | `scripts/check-no-hex.mjs`, `scripts/gen-ui-tokens.mjs` | colour check and token drift check |
| Design docs | `docs/design/*`, `docs/specs/ui-redesign.md` | inventory, baseline, direction, after, test-gate, dependencies |
| Vendored skill | `.agents/skills/ui-ux-pro-max/`, `skills-lock.json` | MIT, design-time only |

Inventory summary: 4 Vercel projects; main-site 7 static pages plus OG/robots/sitemap; web 9 public pages plus 14 signed-in route patterns; atlas 3 pages; example host 3 pages; non-app surfaces: Lineage HTML, Embed SDK theme, chart theme, Atlas map style, OG image. No email templates in repo.

Chosen direction: Schematic base (neutral, border-drawn, near-flat, IBM Plex Sans/Mono); marketing layer (Newsreader display, live SSR visuals); Cartograph warm basemap for Atlas; Embed SDK default = Schematic neutrals + system fonts; "Prism" direction unused.

Token list (`packages/ui/src/tokens/tokens.ts`):
- Colours (light and dark, same keys): background, foreground, surface, card(-foreground), popover(-foreground), muted(-foreground), border, input, ring, primary, secondary, accent (each with -foreground), highlight, success, warning, danger, destructive (each with -foreground), overlay; map-land, map-water, map-road, map-label, map-label-halo, map-contour, map-boundary
- Data-viz: `chart-1..8` categorical, `seq-1..7` sequential, `div-1..7` diverging, choropleth (6 classes over seq-2..7, fill opacity 0.72)
- Fonts: sans, mono, display, system stacks
- Type scale: display 56, h1 36, h2 24, h3 18, body 15, small 13, caption 12
- Radius sm/md/lg/xl = 2/4/6/8 px; shadows sm/md/lg; motion fast/base/slow = 100/160/240 ms, ease `cubic-bezier(0.2, 0, 0, 1)`; control sizes 28/32/40 px

Before/after metrics (from `docs/design/audit-after.md`, local production builds, unthrottled, noise about +/-50 %; b = baseline):
| App / route | LCP ms b → a | TBT ms b → a | KB b → a | Lighthouse a11y/BP/SEO b → a |
|---|---|---|---|---|
| main-site `/` | 104 → 460 | 0 → 99 | 228 → 340 | 100/96/66 → 100/100/66 (66 = robots Disallow, intentional) |
| main-site `/lineage` | 52 → 488 | 0 → 146 | 226 → 324 | → 100/100/66 |
| web `/` | 36 → 132 | 0 → 45 | 150 → 213 | 100/96/100 → 100/100/100 |
| web `/lineage` (empty) | 52 → 152 | 0 → 97 | 284 → 378 | → 100/100/100 |
| web `/docs/embed` | 68 → 152 | 0 → 27 | 182 → 271 | → 100/100/100 |
| web `/app/design-qa` | 1148 → 1356 | 0 → 37 | 158 → 264 | not run |
| web `/app/design-qa/datasources` | 2428 → 3432 | 0 → 32 | 211 → 322 | not run |
| atlas `/` | 60 → 324 | 0 → 150 | 147 → 224 | 100/96/100 → 100/100/100 |
| atlas `/map` (baseline map blank, not like-for-like) | 2556 → 2480 | 150 → 1216 | 1707 → 1125 | not run |
| lineage.html (file://) | n/a | n/a | n/a | axe violations 3 → 0, tap targets < 24 px 31 → 0 |
Full per-route tables: `docs/design/audit-after.md`.

## 4. Database changes
None. No migrations in this phase; no `noesis_` objects touched.

## 5. Decisions made
| Decision | Why | Alternatives rejected |
|---|---|---|
| Schematic base + marketing layer + Cartograph basemap | User delegated pick; wanted a classy, eye-catching site | Other two directions in `direction.md` (Prism unused) |
| Pricing as plan tiers without prices | User decision 2026-12-04 | Priced plans |
| main-site robots.txt stays `Disallow` until Phase 5 | User decision | Open crawling now |
| `noesis-embed` release decided at phase end, not published | User decision | Publish with redesign now |
| shadcn CLI 4.24.0 instead of shadcn MCP | MCP timed out on npx cold download (5/6 MCPs connected) | Retry MCP |
| Parallel worktrees W0-W5 merged serially | Isolation of ownership | Single branch |

## 6. Deviations from spec or architecture
| Deviation | Reason | Doc updated? |
|---|---|---|
| shadcn via CLI, not MCP | MCP unavailable | `docs/design/dependencies.md` |
| Focus-ring check used 15 Tab stops (baseline 8; spec asks 30) | time | `audit-after.md` |
| Lighthouse performance category and real-GPU `/map`, production metrics NOT measured | tooling and local-only run | `audit-after.md` |
| Vercel previews for web/atlas needed a `[vercel deploy]` commit message (`68b4b4b`) | turbo-ignore compares only `HEAD^1` on a new branch | this file |

## 7. Tests and reviews
- Static (run by me today): `pnpm lint` 13/13, `pnpm typecheck` 13/13 (both cached), `check-no-hex` 0, `check-embed-size` ok, token and lineage sync checks up to date.
- Unit (from `docs/design/test-gate.md`, run on `acd8304`, not re-run): vitest 112 files, 2179 passed, 20 skipped; scripts 160 pass; pytest 219 passed.
- E2E local (`test-gate.md`): web console 2, atlas 2, embed-security 4, foundation 2, lineage-viewer 3, perf 1, embed-perf 1 pass; main-site marketing 24 pass; atlas 2 pass, 5 skip (no data); lineage-login 3/3 and lineage-share 10/10 pass only with a throwaway `IP_HASH_SECRET`; **embed-build-dashboard FAIL** (also fails on baseline `279358a`; 5 s pg connect timeout vs slow Sydney pooler).
- NOT RUN (need previews): `embed-sdk-security`, `embed-sdk-perf`, `atlas-perf`, `examples/nextjs-host` `tenants.e2e`, and a re-run of `embed-build-dashboard` on the preview.
- RLS / security tests: n/a (no DB or auth change). security-reviewer: n/a (UI only). code-reviewer: APPROVE, conditional on pre-merge e2e on previews (orchestrator-reported).

## 8. Environment variables
Names only. `IP_HASH_SECRET` (web; required in production builds). Added to `apps/web/.env.local` (64 hex chars, random) on 2026-12-04 at the user's request; `vercel env ls` shows it already set for noesis-web Preview and Production. `NOESIS_EMBED_E2E`, `NOESIS_NEXTJS_HOST_URL`, `PLAYWRIGHT_BASE_URL`, `ATLAS_BASE_URL`, `BASE_URL` (e2e runs). No new runtime variables added by this phase.

## 9. Open issues and known bugs
| Issue | Severity | Location | Suggested fix |
|---|---|---|---|
| Datasources LCP about 2.7-3.4 s local (client fetch after hydration plus about 1.2 s API) | Medium | `apps/web/app/app/[slug]/datasources` | Server-seeded initial data (non-UI change; Phase 5 or user decision) |
| Signed-in TTFB about 1 s (Supabase round trips, unchanged from baseline) | Low | `apps/web` signed-in routes | Phase 5 perf pass |
| Atlas `/map` TTFB-bound (about 2.3 s), no project data, TBT unmeasured on real GPU | Medium | `apps/atlas/app/map` | Measure on preview; data blocked on MahaRERA permission and RBI values |
| embed-build-dashboard e2e fails: 5 s pg connect timeout | Medium (pre-existing) | `packages/query-engine/src/connectors/postgres.ts` (`connectionTimeoutMillis: 5_000`) | Configurable timeout or retry on connect timeout |
| lineage-login/share e2e 500 without `IP_HASH_SECRET` (pre-existing env) | Resolved | `apps/web/.env.local` | Secret added locally on 2026-12-04 |
| `flow.test.ts` cluster-layout test flaky under load (pre-existing) | Low | `packages/lineage-viewer` | Relax timing |
| Newsreader static 500 makes hero headline slightly heavier; display cut about 27 KB/page | Low | `apps/main-site` | User to judge at preview |
| Example host dashboards showed 502 token-mint error locally | Unknown | `examples/nextjs-host/app/api/noesis-token` | Check on preview |
| main-site transfer 248-284 KB excl. prefetch (302-337 incl.) | Low | `apps/main-site` | Accept or trim |
| noesis-embed new defaults and `theme-defaults` subpath unpublished | Info | `packages/embed-sdk` | Release decision at phase end |
| 21 text-less checkbox buttons in loaded lineage filter: names unverified | Low | `packages/lineage-viewer` | Verify accessible names |
| Detail routes, `/lineage/s/[slug]`, atlas `/` signed-in not audited (no data) | Low | see `audit-after.md` NOT MEASURED | Audit on preview |

Cleanup: done on 2026-12-04. Worktrees `noesis-w1`…`w5` and `noesis-wt-direction` were removed and their branches deleted. Local servers on 3010–3012 and the stale 3020 preview server were stopped.

## 10. How to run
```bash
pnpm install
pnpm lint && pnpm typecheck && pnpm test
node scripts/check-no-hex.mjs && node scripts/check-embed-size.mjs
node scripts/gen-ui-tokens.mjs --check && node scripts/sync-lineage-viewer.mjs --check
pnpm -F web build && pnpm -F web start      # then PLAYWRIGHT_BASE_URL=... pnpm test:e2e
```

## 11. Start here (next session)
1. Read `CLAUDE.md`, this file, then `prompts/phase-5-launch.md`.
2. The user reviews the four preview URLs and merges to main themselves. Optional before merging: run the preview e2e with `NOESIS_EMBED_E2E=1` and `NOESIS_NEXTJS_HOST_URL`: `embed-sdk-security`, `embed-sdk-perf`, `atlas-perf`, `examples/nextjs-host` `tenants.e2e`, and re-run `embed-build-dashboard`. If all pass and the user approves, open the PR from `feat/ui-redesign`, merge to main, verify production, remove the worktrees, and update `docs/handoffs/INDEX.md` to COMPLETE. Decide the `noesis-embed` release.
3. Watch out for: stale or Canceled web/atlas previews (add `[vercel deploy]` to a commit message); the main-site robots must stay Disallow until Phase 5; Tailwind v4 `outline-none` kills `outline-2` rings (fixed in `767e7ee`, `035c3af`, do not reintroduce); datasources LCP and Atlas TTFB are known, non-UI; do not add `cn` or other unpinned deps.
