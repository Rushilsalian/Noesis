# Phase 4.5 step 6 — AFTER audit of the redesign

- Date: 2026-12-04
- Commit: 68b4b4b (branch `feat/ui-redesign`, working tree clean; no source files modified)
- Servers: local production builds, pre-started: apps/web :3010, apps/atlas :3011, apps/main-site :3012 (port 3000 not used).
- Auth: test account noesis-design-qa@example.com, workspace `design-qa`, dev Supabase, Playwright storage states (contents never printed). As in the baseline, storage state was applied only to `/app/*`, `/cli/*` (web) and `/map` (atlas); public routes were loaded signed out.
- Tools: Playwright 1.65.1 (Chromium), axe-core 4.14.1, chrome-devtools MCP (Lighthouse desktop, navigation mode), Node 24.18.0, `uv run noesis-lineage render`.
- Raw data: `.design-artifacts/after/results-*.json` (per route x width x scheme), `perf.json` (final perf run), `perf-run3.json`, `perf-allauth.json`, `perf-contended.json` (earlier runs, see Perf caveat), `lighthouse-*/report.{json,html}`. Screenshots: `.design-artifacts/after/<app>/<route-slug>-<width>-<scheme>.png`; lineage HTML in `.design-artifacts/after/lineage-html/`. Baseline untouched in `.design-artifacts/baseline/`.

## Method (same as baseline, deviations marked)

1. Every route x 360/768/1280/1600 x light/dark (reduced motion on, `prefers-color-scheme` emulation): full-page screenshot, console `error`/`pageerror`, HTTP >= 400, horizontal overflow, broken images, missing alt, unnamed links/buttons, heading levels, visible interactive elements < 24 px (inline links excluded), axe-core full run. **Deviation:** focus indicator checked on the first **15** Tab stops (baseline: 8): outline (style != none, width > 0) or box-shadow on the focused element.
2. Perf at 1280 light, cold context per load, no throttling, PerformanceObserver (LCP, layout-shift, longtask - 50 ms) plus response sizes (body + headers). `/map` and `/app/design-qa/datasources`: 5 cold loads, median. `/map` in Chromium with `--use-angle=swiftshader --enable-unsafe-swiftshader`; TTFB from navigation timing.
3. Lighthouse desktop on all 17 P1 routes (a11y / best-practices / SEO). chrome-devtools traces on 4 routes (see Table 5).
4. Additions vs baseline: loaded-lineage state (fixture upload) audited at all widths/schemes; a nonexistent URL (404) per app; `/app` redirect.

Caveats: local, unthrottled. Machine-level noise is large: the same routes were measured in four full runs and the auth-route LCP, TTFB and TBT moved by +/- 30-100 % between runs (examples in Perf caveat). Treat differences under about 50 % as noise. axe cannot read canvas/WebGL text.

## Table 1 — apps/main-site (:3012), P1

Console err = max over 8 loads. a11y s/c = axe serious+critical. Perf at 1280 light (final run). LH = Lighthouse a11y/BP/SEO. "b -> a" = before -> after.

| Route | Console err | Overflow@360 | a11y s/c | Contrast fails | LCP ms (b -> a) | CLS | TBT ms (b -> a) | KB (b -> a) | LH a11y/BP/SEO (b -> a) |
|---|---|---|---|---|---|---|---|---|---|
| / | 0 | no | 0 (moderate landmark-unique x8) | 0 | 104 -> 460 | 0 | 0 -> 99 | 228 -> 340 | 100/96/66 -> 100/100/66 |
| /lineage | 0 | no | 0 | 0 | 52 -> 488 | 0 | 0 -> 146 | 226 -> 324 | -> 100/100/66 |
| /embed | 0 | no | 0 | 0 | 76 -> 524 | 0 | 0 -> 139 | 227 -> 322 | -> 100/100/66 |
| /atlas | 0 | no | 0 | 0 | 48 -> 192 | 0.0001 | 0 -> 28 | 226 -> 320 | -> 100/100/66 |
| /gitql | 0 | no | 0 | 0 | 52 -> 228 | 0 | 0 -> 39 | 228 -> 320 | -> 100/100/66 |
| /about | 0 | no | 0 | 0 | 96 -> 176 | 0 | 0 -> 25 | 227 -> 316 | -> 100/100/66 |
| /contact | 0 | no | 0 | 0 | 44 -> 160 | 0 | 0 -> 45 | 226 -> 304 | -> 100/100/66 |
| /does-not-exist (new) | 1 (the 404 response itself) | no | 0 | 0 | not measured | | | | not run |
| /opengraph-image, /robots.txt, /sitemap.xml | NOT MEASURED in this run (not re-fetched) | | | | | | | | |

Other: 0 broken images, 0 missing alt, 0 unnamed links/buttons, 1 h1, 0 skipped heading levels, 0 focus-indicator gaps in 120 Tab stops per page (15 x 8 loads). Tap targets < 24 px at 360: only "Skip to content" (1x1 until focused; by design), same as baseline. SEO 66 = `is-crawlable` only (robots `Disallow: /`, user decision (c)).

## Table 2 — apps/web (:3010)

| Route | Pri | Console err | Overflow@360 | a11y s/c | Contrast fails | LCP ms (b -> a) | CLS (b -> a) | TBT ms (b -> a) | KB (b -> a) | LH a11y/BP/SEO (b -> a) |
|---|---|---|---|---|---|---|---|---|---|---|
| / | P1 | 0 | no | 0 | 0 | 36 -> 132 | 0 -> 0 | 0 -> 45 | 150 -> 213 | 100/96/100 -> 100/100/100 |
| /sign-in | P1 | 0 | no | 0 | 0 | 40 -> 180 | 0 -> 0 | 0 -> 108 | 255 -> 321 | -> 100/100/100 |
| /lineage (empty) | P1 | 0 | no | 0 | 0 | 52 -> 152 | 0 -> 0.0001 | 0 -> 97 | 284 -> 378 | -> 100/100/100 |
| /lineage (fixture loaded) | P1 | 0 | no | 0 (baseline: moderate landmark-one-main 1, region 2; now 0 moderate) | 0 | not separately measured | | | | Lighthouse NOT RUN on loaded state |
| /lineage/s/[slug] | P1 | NOT MEASURED (no share slug without creating a share) | | | | | | | | |
| /docs/embed | P1 | 0 | no | 0 (moderate landmark-unique x4) | 0 | 68 -> 152 | 0 -> 0 | 0 -> 27 | 182 -> 271 | -> 100/100/100 |
| /docs/embed/quickstart | P1 | 0 | no | 0 (landmark-unique x4) | 0 | 76 -> 200 | 0 -> 0.0024 | 0 -> 23 | 186 -> 278 | -> 100/100/100 (LH CLS 0.046) |
| /docs/embed/security | P1 | 0 | no | 0 (landmark-unique x4) | 0 | 112 -> 192 | 0 -> 0.0005 | 0 -> 24 | 187 -> 278 | -> 100/100/100 |
| /docs/embed/theming | P1 | 0 | no | 0 (landmark-unique x4) | 0 | 68 -> 188 | 0 -> 0 | 0 -> 38 | 185 -> 287 | -> 100/100/100 |
| /docs/embed/api | P1 | 0 | no | 0 (landmark-unique x4) | 0 | 68 -> 188 | 0 -> 0.0006 | 0 -> 22 | 190 -> 281 | -> 100/100/100 |
| /app -> /app/design-qa | P2 | 0 | no | 0 | 0 | redirect | | | | |
| /app/new | P2 | 0 | no | 0 | 0 | 660 -> 1316 | 0 -> 0 | 0 -> 40 | 187 -> 252 | not run |
| /app/design-qa | P2 | 0 | no | 0 | 0 | 1148 -> 1356 | 0 -> 0 | 0 -> 37 | 158 -> 264 | not run |
| /app/design-qa/datasources | P2 | 0 | no | 0 | 0 | 2428 -> **3432** (5 loads 2544-3680) | 0 -> 0 | 0 -> 32 | 211 -> 322 | not run |
| /app/design-qa/datasources/new | P2 | 0 | no | 0 | 0 | not collected -> 1132 | 0 | 100 | 321 | not run |
| /app/design-qa/datasets | P2 | 0 | no | 0 | 0 | 928 -> 1176 | 0 -> 0 | 0 -> 59 | 210 -> 321 | not run |
| /app/design-qa/datasets/new | P2 | 0 | no | 0 | 0 | not collected -> 1684 | 0 | 33 | 327 | not run |
| /app/design-qa/dashboards | P2 | 0 | no | 0 | 0 | 956 -> 1152 | 0 -> 0 | 0 -> 22 | 209 -> 320 | not run |
| /app/design-qa/settings/embed | P2 | 0 | no | 0 | 0 | 1480 -> 1132 | 0.014 -> 0.0063 | 0 -> 17 | 209 -> 320 | not run |
| /cli/device | P2 | 0 | no | 0 | 0 | 620 -> 656 | 0 -> 0 | 0 -> 7 | 187 -> 263 | not run |
| /cli/tokens | P2 | 0 | no | 0 | 0 | 672 -> 844 | 0 -> 0.0036 | 0 -> 54 | 186 -> 262 | not run |
| /does-not-exist (new) | n/a | 1 (the 404 response) | no | 0 s/c; moderate landmark-one-main + region x8 | 0 | not measured | | | | not run |
| /app/[slug]/datasources/[id], datasets/[id], dashboards/[id], /view | P2 | NOT MEASURED (workspace has no such items; no data created) | | | | | | | | |

Other: 0 broken images, 0 missing alt, 1 h1, 0 skipped levels, 0 focus gaps on every web route (first 15 Tab stops; the `/` and `/cli/*` routes have 4-6 focusable elements so fewer stops existed; 404 page has none). Unnamed: the loaded-lineage page has 21 `button[role=checkbox]` without text or aria-label in my probe (filter checkboxes; axe `button-name`/`label` did not flag them, so they are probably labelled by an enclosing label; not verified).

## Table 3 — apps/atlas (:3011)

| Route | Pri | Console err | Overflow@360 | a11y s/c | Contrast fails | LCP ms (b -> a) | CLS | TBT ms (b -> a) | KB (b -> a) | LH a11y/BP/SEO (b -> a) |
|---|---|---|---|---|---|---|---|---|---|---|
| / (signed out) | P1 | 0 | no | 0 | 0 | 60 -> 324 | 0 | 0 -> 150 | 147 -> 224 | 100/96/100 -> 100/100/100 |
| /sign-in | P1 | 0 | no | 0 | 0 | 56 -> 248 | 0 | 0 -> 286 | 250 -> 322 | -> 100/100/100 |
| /map (signed in, software GL, 5 loads) | P2 | 0 | no | 0 | 0 | 2556 -> 2480 (5 loads 2164-4224; not like-for-like, baseline map was blank) | 0 -> 0.006 | 150 -> 1216 (not like-for-like) | 1707 -> 1125 | not run |
| /does-not-exist (new) | n/a | 1 (the 404 response) | no | 0 s/c; moderate landmark-one-main + region x8 | 0 | not measured | | | | |

`/map` TTFB (separate): median **2274 ms** in the final run (2492 and 5055 in two other 5-load sets; server-side render with auth + data). LCP minus TTFB = **206 ms** (final run); in the other sets 196 ms (2688 - 2492) and 2617 ms (7672 - 5055, an outlier set with transfer only 344 KB, i.e. basemap tiles did not finish loading). So LCP is dominated by server TTFB, not by the map draw. TBT 1216 ms is the swiftshader software rasteriser plus map init; on real GPU it will differ (NOT MEASURED).

Map now renders (screenshot `.design-artifacts/after/atlas/map-1280-light.png`): basemap, micro-market polygons, legend, empty-state message ("No registered projects for these filters"), compare checkboxes. Atlas `/` signed-in variant NOT MEASURED.

## Table 4 — Lineage standalone HTML (`noesis-lineage render`, file://)

Rendered from `tools/lineage-cli/tests/fixtures/expected/lineage.json` (same fixture as baseline), no network.

| Route | Console err | Overflow@360 | a11y s/c | Contrast | Tap targets < 24 px @360 | Notes (b -> a) |
|---|---|---|---|---|---|---|
| lineage.html | 0 | no | 0 | 0 (DOM text; canvas/SVG text NOT MEASURED) | 31 -> 0 | axe moderate x3 (no h1, no main, region) -> 0 violations in all 8 loads. Perf NOT MEASURED (file://) |

The 0 tap-target count is for visible controls; the filter checkboxes sit in a Filters popover that is closed on load, so they were not counted (baseline counted them inline). Screenshots: `.design-artifacts/after/lineage-html/render-*.png`.

## Table 5 — chrome-devtools traces (reload, cache ignored) and Lighthouse

Traces LCP (b -> a), CLS: main-site `/` baseline 84 ms -> **367 ms** (TTFB 23, render delay 344), CLS 0; web `/lineage` 68 -> **217 ms** (CLS 0.00); atlas `/` 76 -> **497 ms** (CLS 0.00); atlas `/sign-in` (extra) 634 ms. Traces of main-site `/lineage` and `/embed` NOT RUN (output volume; static pages equivalent to `/`).
Lighthouse: all 17 P1 routes run. Accessibility 100 on all. Best-practices 100 on all (baseline 96, favicon 404 gone). SEO 100 on web/atlas, 66 on main-site (is-crawlable, deliberate). Only failing audit besides that: Lighthouse agentic-browsing CLS 0.046 on `/docs/embed/quickstart` (score 0.99; below the 0.1 target).

## Targets scorecard (P1/P2, local production)

| Target | Result |
|---|---|
| 0 console errors | PASS on all 31 designed routes (0 in 8 loads each). The three intentional 404 URLs log the browser's "Failed to load resource 404" line (1 each). Favicon 404 from baseline: gone (Lighthouse BP 100). |
| 0 overflow at 360 | PASS on every route tested |
| 0 serious/critical a11y | PASS (axe, all routes, all 8 loads; Lighthouse a11y 100 on 17 P1 routes) |
| Text contrast >= 4.5:1 | PASS for DOM text (axe color-contrast 0 everywhere, both schemes). Canvas/WebGL text (graph nodes, map labels, charts) NOT MEASURED |
| LCP <= 2.5 s | PASS everywhere except `/app/design-qa/datasources` (median 3432 ms; 5 loads 2544-3680). `/map` median 2480 ms passes by 20 ms in the final run but two other 5-load sets gave medians 2688 and 7672 ms, so it is NOT reliably within target locally |
| CLS <= 0.1 | PASS everywhere (max 0.0063 observed, 0.046 Lighthouse on quickstart) |
| Spec §9 extras: Lighthouse perf >= 95, TBT <= 200 ms | Lighthouse performance category NOT MEASURED (the tool excludes it; no trace per route). TBT (longtask method): `/map` 1216 ms FAIL (software GL), atlas `/sign-in` 286 ms and `/` 150 ms and main-site `/lineage` 146 ms; baseline TBT for these pages was 0 and most earlier runs of the same pages showed 0-30, so I treat the public-page TBT as noise but did not prove it |
| Focus visible, first 15 Tab stops | PASS: 0 stops without outline/box-shadow across every route and all 8 loads (baseline `/map` first-stop gap is gone). Only checks presence, not contrast of the ring |

## Regressions (worse than baseline), ranked

1. **`/app/design-qa/datasources` LCP 2428 -> 3432 ms (target 2.5 s now FAILS).** TTFB 972 ms, so about 2.4 s of the LCP comes after the HTML. 5 loads: 2544-3680. Earlier runs of this route: 2784, 3204 medians. Screenshot `.design-artifacts/after/web/app-design-qa-datasources-1280-light.png`.
2. **`/map` is TTFB-bound and unstable**: TTFB median 2274 ms (2492, 5055 in other sets) versus baseline LCP 2556 total. LCP minus TTFB is only about 200 ms, so the cost is server-side. TBT 1216 ms under software GL vs 150 ms on the blank baseline map (not like-for-like).
3. **Signed-in web pages are about 20-100 % slower** (e.g. `/app/new` 660 -> 1316, `/app/design-qa` 1148 -> 1356, `/app/design-qa/datasets` 928 -> 1176, `/cli/tokens` 672 -> 844 ms), with TTFB 0.56-1.35 s. Part of this is run noise (see below); `/settings/embed` improved 1480 -> 1132.
4. **Public pages: LCP 2-9x higher in absolute terms** (main-site `/` 104 -> 460, `/lineage` 52 -> 488, web `/` 36 -> 132, atlas `/` 60 -> 324 ms) and transfer +30-60 % (main-site about +95-110 KB, web +60-100 KB, atlas +75 KB). All still far under 2.5 s. Chrome trace of main-site `/` confirms 344 ms render delay (TTFB 23 ms), so the cost is render work not network.
5. **New moderate axe `landmark-unique`** on main-site `/` (8/8 loads) and all 5 docs pages (4/8 loads): duplicate unnamed landmarks (likely two `nav`s). Baseline had none on these pages. Not serious/critical.
6. **404 pages of web and atlas** are the framework default (no themed page; axe moderate landmark-one-main and region; no focusable element). Main-site 404 is themed and has no violations. Baseline did not audit 404s, so this is new coverage, not a measured regression.
7. **Small tap targets** (24 px threshold): docs header "Noesis" link 47x23 on 5 docs routes; breadcrumb links 78x20 / 56x20 on `/datasources/new` and `/datasets/new` (baseline `Cancel` 41x20 on `datasources/new` is no longer listed). Web skip link 24x16 when unfocused (by design).

Perf caveat: four complete runs on the same build gave, for example, `/app/design-qa/datasets` 1068, 1176, 2832 ms, `/app/design-qa/datasources/new` 1156, 1132, 1580 ms, and public web `/` 216, 132 ms; atlas `/map` medians 3392, 7672, 2688, 2480 ms. A first run was discarded because storage state was wrongly applied to public routes (adds a Supabase round trip, TTFB 0.4-1.8 s); that was fixed to match the baseline. The table above is the final run on an otherwise idle machine; earlier runs are kept in `.design-artifacts/after/perf-*.json`.

## Improvements measured (for context)

Lighthouse best-practices 96 -> 100 on all 17 P1 routes; loaded `/lineage` axe moderate (landmark-one-main, region x2) 3 -> 0 and lineage.html (no h1, no main, region) 3 -> 0; lineage.html tap targets 31 -> 0 and web loaded lineage 32 -> 1 (hidden file input); `/map` now draws (basemap + polygons) and its first-Tab-stop focus gap is gone; atlas `/map` tap targets 44 -> 1 (skip link); `/settings/embed` CLS 0.014 -> 0.0063; `/map` transfer 1707 -> 1125 KB.

## Remaining open issues

1. `/app/design-qa/datasources` LCP over target (regression 1) and the server TTFB on signed-in routes (about 1 s) and `/map` (about 2.3 s).
2. `/map` TBT (software GL) and variance; measure on real GPU / Vercel.
3. Moderate axe `landmark-unique` on main-site `/` and docs.
4. Default 404 pages in web and atlas.
5. Sub-24 px breadcrumb and docs logo links.
6. Main-site SEO 66 (is-crawlable): intentional until launch.
7. The 21 text-less checkbox buttons in the loaded lineage filter: verify they have accessible names.
8. Atlas micro-market list still shows all zeros (no data); Atlas has 0 projects so only the empty state is visible.

## NOT MEASURED

- `/lineage/s/[slug]`, `/app/[slug]/datasources/[id]`, `datasets/[id]`, `dashboards/[id]`, `dashboards/[id]/view`: no such data in the test workspace (no data created).
- Atlas `/` signed in; map with project markers or trends (0 projects/HPI rows); `/map` on a real GPU.
- Contrast of canvas/WebGL text (graph nodes, map labels, charts) and of the focus ring itself.
- INP (no scripted interactions beyond Tab). Lighthouse performance category; Lighthouse on loaded lineage and on P2 routes; traces on main-site `/lineage`, `/embed` and the other P1/P2 routes (PerformanceObserver used).
- TBT is from longtask observation and was noisy; lineage.html performance (file://).
- `/opengraph-image`, `/robots.txt`, `/sitemap.xml` not re-fetched. Loading/error boundary states not triggered. Focus beyond the first 15 Tab stops (spec asks 30).
- Visual review in this report is limited to the loaded-lineage and `/map` screenshots; other screenshots were captured but not inspected line by line.
- Production (Vercel) metrics: everything is local.
