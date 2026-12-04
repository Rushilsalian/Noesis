# Phase 4.5 step 2 — Baseline UI audit (before redesign)

- Date: 2026-12-04
- Commit: 279358a (branch `feat/ui-redesign`, working tree clean; no source files modified)
- Servers: local production builds, pre-started. apps/web :3010, apps/atlas :3011, apps/main-site :3012 (port 3000 not used).
- Auth: test account noesis-design-qa@example.com, workspace `design-qa`, dev Supabase, via Playwright storage states (contents never printed).
- Tools: Playwright 1.65.1 (Chromium 159.0.8154.6), axe-core 4.14.1, chrome-devtools MCP (Chrome 158, Lighthouse 13.6.0), Node 24.18.0.
- Raw data: `.design-artifacts/baseline/results-<app>.json` (per route x width x scheme), `perf.json`, `lighthouse-*/report.{json,html}`.
- Screenshots: `.design-artifacts/baseline/<app>/<route-slug>-<width>-<scheme>.png` (full page; widths 360/768/1280/1600; light and dark via `prefers-color-scheme` emulation, reduced motion on).

## Method

1. For every route x 4 widths x 2 schemes (8 loads each, 256 loads total): full-page screenshot; console `error` and `pageerror`; HTTP >= 400 responses; `documentElement.scrollWidth > clientWidth`; broken images; images without `alt`; unnamed links/buttons; heading levels (h1 count, skipped levels); focus indicator on the first 8 Tab stops (outline or box-shadow present on the focused element); visible interactive elements under 24 px (inline links excluded); axe-core full rule run (serious/critical counted; `color-contrast` counted separately).
2. Performance (LCP, CLS, TBT, transfer) at 1280 px, light, cold context, no throttling. For all P1/P2 routes these were collected with in-page PerformanceObserver (LCP, layout-shift, longtask minus 50 ms) and Playwright response sizes (body + headers, compressed as served). chrome-devtools performance traces (reload, cache ignored) were additionally run on only 5 routes: main-site `/`, `/lineage`, `/embed`; web `/lineage`; atlas `/` (LCP 84, 65, 90, 68, 76 ms; CLS 0.00 for all; they agree with the PerformanceObserver values). A trace per remaining P1 route was NOT RUN (output was boilerplate-heavy and static routes are equivalent); the PerformanceObserver values are the measurement for those. The chrome-devtools trace summary does not report TBT, so TBT is from longtask observation.
3. Lighthouse (chrome-devtools, desktop, navigation mode) on all 17 P1 routes except noted.
4. Visual observations from screenshots.

Caveats: local production build on localhost, no network throttle, so LCP/TBT are optimistic versus Vercel. axe does not check text drawn inside canvas/SVG-as-image or WebGL; contrast of graph nodes and map labels is therefore NOT MEASURED. TBT/INP: INP not measured (no scripted interactions beyond Tab).

## Table 1 — apps/main-site (:3012), all P1

Columns: console err = max over 8 loads; overflow@360 = scrollWidth > clientWidth; a11y s/c = axe serious+critical (max across 8 loads); contrast = axe color-contrast nodes failing; LCP/CLS/TBT/KB at 1280 light; LH = Lighthouse a11y / best-practices / SEO.

| Route | Console err | Overflow@360 | a11y s/c | Contrast fails | LCP ms | CLS | TBT ms | Transfer KB | LH a11y/BP/SEO |
|---|---|---|---|---|---|---|---|---|---|
| / | 0 | no | 0 | 0 | 104 | 0 | 0 | 228 | 100/96/66 |
| /lineage | 0 | no | 0 | 0 | 52 | 0 | 0 | 226 | 100/96/66 |
| /embed | 0 | no | 0 | 0 | 76 | 0 | 0 | 227 | 100/96/66 |
| /atlas | 0 | no | 0 | 0 | 48 | 0 | 0 | 226 | 100/96/66 |
| /gitql | 0 | no | 0 | 0 | 52 | 0 | 0 | 228 | 100/96/66 |
| /about | 0 | no | 0 | 0 | 96 | 0 | 0 | 227 | 100/96/66 |
| /contact | 0 | no | 0 | 0 | 44 | 0 | 0 | 226 | 100/96/66 |
| /opengraph-image | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | HTTP 200 image/png; image content not reviewed (NOT MEASURED: not opened visually) |
| /robots.txt | n/a | | | | | | | | 200, body `Disallow: /` for `User-agent: *` |
| /sitemap.xml | n/a | | | | | | | | 200 application/xml, 7 URLs on noesis-site.vercel.app |

Other metrics, all 7 pages: 0 broken images, 0 images without alt (no `<img>` elements found), 0 unnamed links/buttons, 1 h1, 0 skipped heading levels, 0 focus-indicator gaps in the first 7-8 Tab stops. Tap targets under 24 px at 360: only the "Skip to content" link (1x1 px until focused; by design).

## Table 2 — apps/web (:3010)

| Route | Pri | Console err | Overflow@360 | a11y s/c | Contrast fails | LCP ms | CLS | TBT ms | Transfer KB | LH a11y/BP/SEO |
|---|---|---|---|---|---|---|---|---|---|---|
| / | P1 | 0 | no | 0 | 0 | 36 | 0 | 0 | 150 | 100/96/100 |
| /sign-in | P1 | 0 | no | 0 | 0 | 40 | 0 | 0 | 255 | 100/96/100 |
| /lineage (empty) | P1 | 0 | no | 0 | 0 | 52 | 0 | 0 | 284 | 100/96/100 |
| /lineage (fixture loaded, graph) | P1 | 0 | no | 0 | 0 | not separately measured | | | | axe moderate: landmark-one-main 1, region 2; Lighthouse NOT RUN on loaded state |
| /lineage/s/[slug] | P1 | NOT MEASURED (no discoverable share slug without creating a share) | | | | | | | | |
| /docs/embed | P1 | 0 | no | 0 | 0 | 68 | 0 | 0 | 182 | 100/96/100 |
| /docs/embed/quickstart | P1 | 0 | no | 0 | 0 | 76 | 0 | 0 | 186 | 100/96/100 |
| /docs/embed/security | P1 | 0 | no | 0 | 0 | 112 | 0 | 0 | 187 | 100/96/100 |
| /docs/embed/theming | P1 | 0 | no | 0 | 0 | 68 | 0 | 0 | 185 | 100/96/100 |
| /docs/embed/api | P1 | 0 | no | 0 | 0 | 68 | 0 | 0 | 190 | 100/96/100 |
| /app (redirects to /app/design-qa) | P2 | 0 | no | 0 | 0 | n/a (redirect) | | | | |
| /app/new | P2 | 0 | no | 0 | 0 | 660 | 0 | 0 | 187 | not run (P2) |
| /app/design-qa | P2 | 0 | no | 0 | 0 | 1148 | 0 | 0 | 158 | not run |
| /app/design-qa/datasources | P2 | 0 | no | 0 | 0 | 2428 | 0 | 0 | 211 | not run |
| /app/design-qa/datasources/new | P2 | 0 | no | 0 | 0 | not collected | | | | not run |
| /app/design-qa/datasources/[id] | P2 | NOT MEASURED (workspace has no datasources; no data created) | | | | | | | | |
| /app/design-qa/datasets | P2 | 0 | no | 0 | 0 | 928 | 0 | 0 | 210 | not run |
| /app/design-qa/datasets/new | P2 | 0 | no | 0 | 0 | not collected | | | | not run |
| /app/design-qa/datasets/[id] | P2 | NOT MEASURED (no datasets) | | | | | | | | |
| /app/design-qa/dashboards | P2 | 0 | no | 0 | 0 | 956 | 0 | 0 | 209 | not run |
| /app/design-qa/dashboards/[id], /[id]/view | P2 | NOT MEASURED (no dashboards) | | | | | | | | |
| /app/design-qa/settings/embed | P2 | 0 | no | 0 | 0 | 1480 | 0.014 | 0 | 209 | not run |
| /cli/device | P2 | 0 | no | 0 | 0 | 620 | 0 | 0 | 187 | not run |
| /cli/tokens | P2 | 0 | no | 0 | 0 | 672 | 0 | 0 | 186 | not run |

The 0 contrast figure for every web route is from axe in both schemes at all four widths (the loaded `/lineage` graph's canvas-node text is not checkable by axe; see Visual observations).

## Table 3 — apps/atlas (:3011)

| Route | Pri | Console err | Overflow@360 | a11y s/c | Contrast fails | LCP ms | CLS | TBT ms | Transfer KB | LH a11y/BP/SEO |
|---|---|---|---|---|---|---|---|---|---|---|
| / (signed out) | P1 | 0 | no | 0 | 0 | 60 | 0 | 0 | 147 | 100/96/100 |
| /sign-in | P1 | 0 | no | 0 | 0 | 56 | 0 | 0 | 250 | 100/96/100 |
| /map (signed in) | P2 | 0 | no | 0 | 0 | 2556 | 0 | 150 | 1707 | not run (P2) |

`/` signed-in variant (CTA changes) NOT MEASURED. `/map`: map canvas rendered blank in headless Chromium in all 8 screenshots (no console error recorded); whether that is missing WebGL/headless, blocked tiles/style, or empty data (Atlas has 0 projects) was not determined. So map styling, markers, legend-on-map and basemap contrast are NOT MEASURED.

## Table 4 — Lineage standalone HTML (`noesis-lineage render`, file://)

Rendered locally from `tools/lineage-cli/tests/fixtures/expected/lineage.json` with `uv run noesis-lineage render -i ... -o .design-artifacts/baseline/lineage-html/lineage.html` (no network, 2.1 MB file).

| Route | Console err | Overflow@360 | a11y s/c | Contrast fails | Perf | Notes |
|---|---|---|---|---|---|---|
| lineage.html (graph, 45 objects) | 0 | no | 0 | 0 (graph text is canvas/DOM nodes, see below) | NOT MEASURED (file://, not P1 trace) | axe moderate: no h1 (page-has-heading-one), no `<main>` (landmark-one-main), content outside landmarks (region). 31 sub-24 px targets at 360 |

## Tap targets under 24 px (360 px, light)

- web `/lineage` loaded graph: 32 (node "Collapse" buttons render 5x2 px at default zoom; filter checkboxes 16x16; All/None buttons 32x22 and 47x22).
- lineage.html: 31 (same components).
- atlas `/map`: 44 (compare checkboxes 16x16 in the micro-market list, 1 per row).
- web `/app/design-qa/datasources/new`: 1 (Cancel link 41x20).
- web `/lineage` empty: 1 (visually-hidden file input 1x1; false positive).
- main-site: 1 per page (Skip link, by design).
- All other routes: 0.

## Issues ranked by severity

No serious or critical axe violation, no console error, no horizontal overflow at 360, no contrast failure was found on any audited route. Therefore nothing meets the "serious/critical" bar; ranking below is by measured impact.

1. **Atlas `/map` is heavy and slow.** LCP 2556 ms (target <= 2.5 s: FAIL by 56 ms), TBT 150 ms, transfer 1707 KB (about 7-10x any other route). Screenshot: `.design-artifacts/baseline/atlas/map-1280-light.png`.
2. **Atlas `/map` first Tab stop has no visible focus indicator** (1 of the first 8 Tab stops across all 8 width/scheme loads). `.design-artifacts/baseline/atlas/map-*-*.png`. Which element was not recorded (NOT MEASURED).
3. **Web console routes load slowly vs the public ones:** `/app/design-qa/datasources` LCP 2428 ms (within 2.5 s by 72 ms), `/settings/embed` 1480 ms with CLS 0.014 (the only non-zero CLS), `/app/design-qa` 1148 ms. These are server-rendered signed-in pages on an empty workspace, so they will likely grow with data.
4. **Lineage graph tap targets and legibility:** node "Collapse" buttons 5x2 px, filter checkboxes 16x16, All/None 22 px high; node text approximately 4-6 px at default fit-to-view in both the app and the standalone HTML. Screenshots: `.design-artifacts/baseline/web/lineage-loaded-1280-dark.png`, `.design-artifacts/baseline/lineage-html/render-1280-light.png`.
5. **Standalone lineage.html lacks h1, `<main>` landmark and region structure** (axe moderate x3 on every load). Same in web `/lineage` loaded state (landmark-one-main, region x2). Screenshot: `.design-artifacts/baseline/lineage-html/render-1280-light.png`.
6. **Atlas `/map` compare checkboxes 16x16** (44 on page at 360); long list of 40+ micro-markets all showing 0 with no empty-state message. `.design-artifacts/baseline/atlas/map-360-light.png`.
7. **No favicon:** `/favicon.ico` returns 404 on :3010 (checked) and DevTools/Lighthouse report one "Failed to load resource 404" per page on all three apps, failing Lighthouse "errors-in-console" (best-practices 96 on every route). Playwright headless did not record this request, so my console-error column shows 0; the Lighthouse run does show it.
8. **Main-site indexing disabled:** `robots.txt` is `Disallow: /` in this local build, so Lighthouse SEO is 66 (is-crawlable fails) on all 7 pages. Probably deliberate pre-launch gating (not verified against the production environment variable; NOT MEASURED on the live site).
9. **Datasources/new "Cancel" link 41x20 px** (below 24 px height). `.design-artifacts/baseline/web/datasources-new-360-light.png`.
10. **Home hero on main-site wastes right half at >= 1280 px** (see Visual observations); not an accessibility fault.

Targets scorecard (P1/P2, local production): console errors 0 PASS (excluding favicon 404 seen by Lighthouse); overflow@360 0 PASS; serious/critical a11y 0 PASS; text contrast >= 4.5:1 PASS for DOM text (canvas/map text NOT MEASURED); LCP <= 2.5 s FAIL only on `/map`; CLS <= 0.1 PASS everywhere.

## Visual observations (feed the design direction)

- **Colour system:** one indigo accent plus neutral greys on all three apps; dark mode follows OS only (no toggle). Dark backgrounds differ by surface: console/site are blue-black (`#0b0f1a`-like), the lineage graph canvas is a flat neutral near-black (`#141414`-like) with dark-navy node cards, so Lineage does not match the other dark surfaces. (Colours judged from screenshots, not read from CSS, except the hex-count inventory in `inventory.md` §4.)
- **Hard-coded colours:** per inventory, 23 hex in `packages/charts/src/theme.ts`, 8 in `packages/lineage-viewer/src/flow.ts`, 4 in atlas `map-view.tsx`; lineage edge colours (reads grey, writes orange, calls purple, fk teal, references grey-dashed) and node status stripes (orange, cyan, red, purple) are a separate palette from the UI accent.
- **Type scale:** system sans stack; main-site hero h1 is very large (about 60 px) against a 16 px body with sub-14 px metadata lines ("Who it is for", Coming soon pills); console h1 about 24 px. The Atlas map page's source/attribution text is about 11-12 px, and the lineage node subtext is smaller still. No consistent heading-size step between marketing and console.
- **Spacing:** main-site cards are consistent (24 px padding, 16 px gaps) but the product grid is uneven: the Atlas card is narrower than the others at 1280 and leaves a gap beside it (`.design-artifacts/baseline/main-site/home-1280-light.png`). Console pages are sparse: `/app/design-qa` shows a centred message in an otherwise blank 900 px viewport.
- **Empty states:** console empty states are text plus dashed-border box (datasources: "No datasources yet", buttons "Add demo data" and "New datasource"); they are clear and not broken, but plain and without illustration or primary-action emphasis in light mode. Workspace home is a single sentence with three underlined links in black (not the accent colour). Atlas `/map` shows a blank map frame and a table of all zeros with no explanation beyond a counts column.
- **Responsive:** the console nav at 360 becomes a horizontally scrolling tab strip with "Embed settings" cut off at the edge (no scroll hint); main-site collapses to a "Menu" button at 360; no layout overflow anywhere.
- **Loading/error states:** none observed or exercised (error pages and loading skeletons NOT MEASURED).
- **Lineage:** light and dark both functional, search/filter toolbar consistent with buttons elsewhere; graph at fit-to-view makes node text unreadable until zoomed; minimap is the same grey in both themes with weak contrast to the canvas.

## NOT MEASURED

- `/lineage/s/[slug]`: no discoverable share slug without creating a share.
- `/app/[slug]/datasources/[id]`, `datasets/[id]`, `dashboards/[id]`, `dashboards/[id]/view`: test workspace has no such items (no data created); list empty states audited instead.
- Atlas map rendering, markers, trends, micro-market panel with data: blank map in headless, 0 projects/HPI.
- Atlas `/` when signed in.
- Contrast of canvas/WebGL text (lineage graph nodes, map labels, charts).
- INP (no scripted interactions); TBT for the loaded lineage state.
- chrome-devtools traces on 12 of 17 P1 routes (PerformanceObserver values used); Lighthouse on loaded lineage state and on P2 routes.
- `/opengraph-image` visual review.
- Loading/error pages, 404 page, focus-visibility beyond the first 8 Tab stops.
- Embed SDK default theme and chart theme in situ (only inventory hex counts).
- Production (Vercel) metrics; all numbers are local.
