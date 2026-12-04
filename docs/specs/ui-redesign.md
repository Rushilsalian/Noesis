# Spec: ui-redesign (Phase 4.5)

Status: draft for approval · Branch `feat/ui-redesign` · Prompt `prompts/phase-4.5-ui-redesign.md` (steps 4–6)
Inputs: `docs/design/inventory.md`, `docs/design/audit-baseline.md`, `docs/design/direction.md`

## 1. Decision record

The decision is final and recorded in `docs/design/direction.md` under "Decision":

- **Schematic everywhere.** This covers tokens, IBM Plex Sans + Plex Mono, radius 2/4/6/8, near-flat elevation, calm motion (100/160/240 ms, `cubic-bezier(0.2,0,0,1)`) and the Schematic categorical, sequential and diverging palettes. Contrast and CVD numbers are in direction.md.
- **Marketing site:** Schematic plus a marketing layer:
  - Newsreader (OFL) for display headlines only.
  - Live product visuals in the hero.
  - Restrained motion borrowed from Magic UI: blueprint grid, edge beam/draw-in, count-up numbers. All of it is off under `prefers-reduced-motion` and causes no layout shift.
  - Generous whitespace and a dark hero band.
  - Bar: classy, attractive, eye-catching.
- **Atlas basemap:** Cartograph's warm land/water/road and contour backdrop, under Schematic UI chrome. Choropleth uses the Schematic sequential ramp, subject to the §4.2 contrast check.
- **Embed SDK default:** Schematic neutrals with system fonts. Customer overrides win.
- **Prism:** not used.

## 2. Scope and strict out-of-scope

| Surface | In scope |
|---|---|
| `apps/main-site` | all 7 pages, header/footer, OG images, metadata, favicon |
| `apps/web` | `/`, `/sign-in`, `/lineage`, `/lineage/s/[slug]`, `/docs/embed/**`, `/app/**`, `/cli/*`, favicon |
| `packages/lineage-viewer` + `noesis-lineage render` HTML | graph, nodes/edges, toolbar, filter/detail panels, standalone shell |
| `apps/atlas` | `/`, `/sign-in`, `/map` (map style, controls, panels, legend, states), favicon |
| `packages/charts`, `packages/embed-sdk` | theme alignment only |
| `examples/nextjs-host` | visual shell only |
| `packages/ui` (new) | tokens, Tailwind theme, shadcn components, layout primitives |

**Out of scope. Any of these is a stop-and-ask:**
- Route handlers (`app/api/**`, `/auth/*`, crons), request/response shapes, Zod contracts in `packages/shared`.
- Migrations, RLS, Supabase auth config and email templates, `proxy.ts`, CSP/security headers in `next.config.ts`.
- Data fetching, query keys and caching.
- URLs and route segments. Only exception: the Next.js metadata files listed in §5.1/§5.6 (`opengraph-image`, `icon`, `apple-icon`).
- `robots.ts` / `sitemap.ts` logic.
- Behaviour. The allowed exceptions are presentation-only additions: the theme toggle (§3.3), relocated controls that trigger the same existing action (§4.3), skeletons/`loading.tsx` and empty-state copy.

**Contracts / DB / Vercel:**
- No Zod, route, DB or `noesis_` object changes, so db-engineer has no work.
- Vercel: no runtime, cron or caching changes. The only config edit allowed is adding `@noesis/ui` to `transpilePackages` in each app's `next.config.ts`.

**E2E:** stays green. Selectors may only move to roles or `data-testid`. Do not remove or rename any existing `data-testid`, `aria-label`, `id`, or the `data-atlas-map-ready` hook. Before editing, each workstream greps `apps/*/e2e/*.ts` for selectors that hit its files.

## 3. `packages/ui` design

### 3.1 Layout (`@noesis/ui`, private, `"sideEffects": ["*.css"]`)

```
packages/ui/
  package.json            exports: "./styles.css", "./marketing.css", "./tokens", "./components/*",
                          "./layout/*", "./lib/cn", "./hooks/*"
  components.json         shadcn config for the package (style new-york, css src/styles/theme.css, aliases @noesis/ui/*)
  src/tokens/tokens.ts    SINGLE SOURCE OF TRUTH (typed, pure constants; no CSS, no React)
  src/tokens/color-math.ts  WCAG ratio, CIEDE2000, Machado CVD (dev/test helpers, tree-shaken)
  src/tokens/tokens.test.ts contrast + CVD + ramp-monotonic assertions (ports direction.md numbers)
  src/styles/tokens.css   GENERATED from tokens.ts by scripts/gen-ui-tokens.mjs (never hand-edited)
  src/styles/theme.css    @theme inline mapping, dark custom variant, base layer (body, focus ring, reduced motion)
  src/styles/styles.css   @import tokens.css + theme.css + tw-animate-css
  src/styles/marketing.css  marketing layer only (grid backdrop, beam/draw-in keyframes, display type)
  src/lib/cn.ts           clsx + tailwind-merge
  src/components/*.tsx    shadcn components (restyled only through tokens)
  src/layout/*.tsx        primitives (§3.5)
  src/hooks/use-reduced-motion.ts, use-in-view.ts
  assets/noesis-mark.svg  icon source (currentColor, media-query dark)
scripts/gen-ui-tokens.mjs (+ .test.mjs)   writes tokens.css; `--check` exits 1 on drift (pattern of sync-lineage-viewer.mjs)
```

How the TS tokens are used:
- `scripts/gen-ui-tokens.mjs` imports `tokens.ts` through Node 24 type stripping.
- Canvas and other non-CSS consumers import `@noesis/ui/tokens`: charts fallbacks, MapLibre, the OG image, `export-image.ts`.
- DOM consumers use only the CSS variables.

### 3.2 Tokens (CSS variables, light + dark)

Naming follows shadcn so components work unmodified, with Noesis additions. The Schematic amber `accent` is renamed `highlight`, because shadcn reserves `accent` for the subtle hover surface.

| Group | Variables |
|---|---|
| Core | `--background --foreground --surface --card --card-foreground --popover --popover-foreground --muted --muted-foreground --border --input --ring` |
| Action | `--primary --primary-foreground --secondary(=muted) --secondary-foreground --accent(=muted hover) --accent-foreground --highlight --highlight-foreground` |
| Status | `--success --warning --danger --destructive(=danger)` plus `-foreground` for each |
| Data viz | `--chart-1..8`, `--seq-1..7`, `--div-1..7` (Schematic, per mode) |
| Map (Cartograph values) | `--map-land --map-water --map-road --map-label --map-label-halo --map-contour --map-boundary` |
| Type | `--font-sans --font-mono --font-display`, plus scale `--text-display/h1/h2/h3/body/small/caption` (56/36/24/18/15/13/12) |
| Shape | `--radius-sm/md/lg/xl` (2/4/6/8), `--shadow-sm/md/lg` (per mode) |
| Motion | `--duration-fast/base/slow`, `--ease-standard` |

Dark mode works through both a class and the OS setting, generated in this order:
- `:root{light}`
- `@media (prefers-color-scheme: dark){:root:not(.light){dark}}`
- `:root.dark, .dark{dark}`. The scoped `.dark` lets the marketing hero band force dark on one section.

`theme.css` declares:
```
@custom-variant dark { &:where(.dark, .dark *) { @slot } @media (prefers-color-scheme: dark) { &:where(:not(.light, .light *)) { @slot } } }
```
It also resets Tailwind's default palette (`--color-*: initial`, keeping `transparent` and `currentColor`), so `bg-white` or `text-slate-500` no longer generate. §7 catches leftovers.

Tailwind v4 has no JS preset, so the "preset" is `@noesis/ui/styles.css`. Each app's `globals.css` becomes `@import "tailwindcss"; @import "@noesis/ui/styles.css"; @source "../../../packages/ui/src";` plus its existing `@source` lines.

### 3.3 Fonts and theme toggle

- **Next apps:** `next/font/google` (self-hosted at build, satisfies Atlas `font-src 'self'`):
  - IBM Plex Sans 400/500/600 → `--font-sans`
  - IBM Plex Mono 400/500 → `--font-mono`
  - Newsreader (variable, opsz) → `--font-display`, main-site only
  - `display: swap`; preload Sans 400/600 only. main-site drops Inter.
- **Embed SDK:** system stack (no font download, keeps budget and customer neutrality).
- **Lineage standalone HTML:** decided to use the system stack (`"IBM Plex Sans", system-ui, …`, so a local Plex install is used), not inlined fonts. Reasons:
  - The file is already 2.1 MB.
  - Inlined base64 woff2 for 2 families × 2 weights adds about 120–160 KB.
  - Hash-pinned byte-for-byte drift check (`sync-lineage-viewer.mjs --check`).
  - Graph legibility comes from LOD (§4.3), not the typeface.
- **OG images (`next/og`):** need font bytes, so commit Plex Sans 600 and Newsreader 500 TTF subsets plus `OFL.txt` under `apps/main-site/app/_og/fonts/`.
- **Theme toggle** (System/Light/Dark):
  - `src/layout/theme-toggle.tsx`, client-only, `localStorage['noesis-theme']`.
  - A pre-paint inline script (`theme-script.tsx`) sets the `light`/`dark` class on `<html>` with `suppressHydrationWarning`. Inline scripts are already permitted by Atlas's CSP; no CSP edit.
  - Placed in the header of the console, docs, lineage (app and standalone), Atlas and marketing.

### 3.4 shadcn/ui setup

- **Decided: components live once, in `packages/ui/src/components`** (shadcn monorepo mode).
  - `packages/ui/components.json` is the real config.
  - Each of `apps/web`, `apps/atlas` and `apps/main-site` gets a minimal `components.json` whose `ui`/`utils` aliases point to `@noesis/ui/components` / `@noesis/ui/lib/cn`, so the MCP/CLI resolves the workspace.
- **Install:** run the shadcn MCP from `packages/ui`. If the MCP is unavailable, use `npx shadcn@4.24.0 add <name> -c packages/ui` (exact version pinned).
- **After install,** strip any literal colours and keep the token classes only.
- **Components:**
  - Forms: button, input, textarea, label, select, checkbox, radio-group, switch
  - Containers: card, badge, separator, tabs, accordion (docs/FAQ)
  - Overlays: dialog, alert-dialog, sheet (mobile nav), dropdown-menu, popover, tooltip
  - Data and states: table, skeleton, alert, scroll-area, breadcrumb, navigation-menu (marketing)
  - Not added: `sonner`/toasts, `command`, `@tanstack/react-table`
- **Control sizes:** sm 28 / md 32 / lg 40 px. Every interactive target is ≥ 24 × 24 CSS px, with spacing included (WCAG 2.5.8).

### 3.5 Layout primitives (`src/layout/`)

| Primitive | Notes |
|---|---|
| `AppShell` | skip link, `<header>`, `<nav>` sidebar (≥ 1024 px) / `Sheet` drawer (< 1024 px, fixes the clipped console tab strip), `<main id="main">` |
| `PageHeader` | breadcrumb, single `h1`, description, actions slot |
| `Sidebar` | sections, active state via `aria-current="page"`, collapsible |
| `EmptyState` / `LoadingState` / `ErrorState` | Lucide icon, title, body, one primary + optional secondary action. Error uses `role="alert"`; loading uses skeletons with reserved size (no CLS) |
| `DataTable` | shadcn `Table` + caption, sticky header, numeric columns `tabular-nums` right-aligned, empty row slot; no sorting (no behaviour change) |
| `StatTile` | label (mono eyebrow), value (`tabular-nums`), delta with icon + text (never colour alone) |
| `ThemeToggle`, `ThemeScript` | §3.3 |

### 3.6 New dependencies (justify in the PR description, exact pins)

| Dependency | Why |
|---|---|
| `lucide-react` (ISC) | One icon set (prompt + ui-designer rule); per-icon ESM imports tree-shake to about 0.5–1 KB each; shadcn's default. Never imported by `packages/embed-sdk` |
| `radix-ui` | shadcn primitives: accessible focus management |
| `class-variance-authority` | shadcn variants |
| `clsx`, `tailwind-merge` | shadcn variants |
| `tw-animate-css` | CSS-only enter/exit animations; replaces `tailwindcss-animate` |

- Magic UI is reference only. Effects are re-implemented in CSS plus an IntersectionObserver hook, so `motion`/framer-motion is not added.
- No `@tailwindcss/typography` (docs prose is a token-styled component).

### 3.7 Favicons and app icons

The audit found a `/favicon.ico` 404 on all three apps, which costs Lighthouse BP 96. Fix with:
- Per app: `app/icon.svg` (from `noesis-mark.svg`), `app/favicon.ico` (32 px), `app/apple-icon.png` (180 px).
- Atlas and Lineage may use a product glyph variant of the mark.
- `examples/nextjs-host` gets its own fictional-brand icon.

## 4. Theme alignment of shared surfaces

### 4.1 Charts (`packages/charts/src/theme.ts`)

- `defaultTheme` reads `var(--chart-1..8)`, `var(--foreground)`, `var(--muted-foreground)`, `var(--border)`, `var(--card)`, `var(--font-sans)`.
- Concrete fallbacks come from `@noesis/ui/tokens` (light), not literals.
- `lightTheme`/`darkTheme` are built from tokens.
- Extend `ChartTheme` with these fields, used by the option builders:
  - `tooltip` {bg `--popover`, border `--border`, text, `shadow-lg`, radius md, mono figures}
  - `axis` {line `--input`, label `--muted-foreground` 12 px}
  - `splitLine` (`--border`, dashed)
  - `sequential`, `diverging`
- Rules:
  - More than 5 series uses a legend with values or direct labels.
  - Default animation ≤ 240 ms and none under reduced motion.
  - The embed SDK keeps mapping its `--noesis-chart-*` to the palette (unchanged mechanism).

### 4.2 Atlas MapLibre style and choropleth (owned by W4, specified here)

**Basemap:** keep `STYLE_URL` (OpenFreeMap liberty, CSP-allowed).
- Create the map without a style and call `map.setStyle(STYLE_URL, { transformStyle })`.
- A pure `basemap.ts` recolours background/landcover/landuse → `--map-land`, water → `--map-water`, roads → `--map-road`, labels → `--map-label` + halo.
- Token values are resolved at runtime via `getComputedStyle`, so dark mode follows.
- On scheme change, call `setStyle` again (keeping sources and layers through `transformStyle`).
- Contour backdrop: a CSS/SVG pattern (`--map-contour`) behind the map container. It is visible while tiles load and in the failure state, and doubles as a cheap LCP-safe placeholder.

**Overlay layers:** literal colours in `map-view.tsx`, `classing.ts`, `legend.tsx` and `export-image.ts` move to tokens.
- Selected: `--foreground`
- Compare: `--highlight`
- Boundary: `--map-boundary`
- Aggregate circles: `--foreground` @ 0.28 with a `--card` stroke
- Popup: token classes
- Hatch: `--muted-foreground`

**Choropleth:**
- The 6 classes use `--seq-2..7`. `--seq-1` is too close to warm `--map-land`.
- Acceptance test in `tokens.test.ts`, composited at the actual `fill-opacity` over `--map-land`, both modes:
  - adjacent classes ΔE00 ≥ 6 (worst CVD)
  - class 1 vs land ΔE00 ≥ 10
  - `--map-boundary` vs land ≥ 3:1
  - `--map-label` on halo ≥ 4.5:1
- If it fails, raise `fill-opacity` (0.72 → 0.85) and re-test. If it still fails, use Cartograph's sequential ramp for the map only and record that in direction.md.
- The legend stays numeric, with hover/focus values.

### 4.3 Lineage graph (`packages/lineage-viewer`, owned by W2)

**Nodes:** rectangular (`--radius-sm`), `--card` fill, `--border` (interactive: `--input`).
- Type dot plus text label: table `--chart-1`, procedure `--chart-2`, view `--chart-3`, function `--chart-5`.
- Status stripe: partial `--warning`, failed `--danger`, plus an icon and `aria` text.
- Selected: 2 px `--primary` stroke and a 14% primary halo.

**Edges** (`EDGE_STYLES` → CSS variables in SVG `style`):
| Kind | Stroke |
|---|---|
| reads | `--input` |
| writes | `--chart-2` |
| calls | `--chart-5` dashed |
| fk | `--chart-3` dotted |
| references | `--muted-foreground` dashed |
- The bundle label background is `--card`.
- Selected read/write edges get the dashed flow animation, which is static under reduced motion.
- Verify `html-to-image` export resolves the variables. Add a test.

**Fit-to-view legibility** (audit: 4–6 px text): level-of-detail by zoom (`useStore` transform).
- Below zoom 0.6, objects render as compact type-coloured blocks without text.
- Cluster (schema) labels render at constant screen size ≥ 12 px via `NodeToolbar`/counter-scale.
- Name labels appear at zoom ≥ 0.6, where they are ≥ 11 px on screen.
- Fit-to-view keeps `minZoom` unchanged (no behaviour change to navigation).

**Tap targets:**
- Below the LOD threshold the in-canvas "Collapse" control is not rendered.
- The same collapse/expand action is offered as ≥ 24 px buttons per schema in the filter panel.
- Filter checkboxes sit in ≥ 24 px label rows. All/None use Button sm (28 px).
- Keep the existing `aria-label`s.

**Landmarks** (axe moderate ×3):
- Standalone and in-app viewer get `<main>`, a single `h1` ("Lineage" + file/report name), and toolbar/panels in labelled regions.
- Minimap uses tokens for node and mask colours in both modes.

### 4.4 Embed SDK default (`packages/embed-sdk/src/core/styles.ts`)

- New `:host` defaults (Schematic light):
  - `--noesis-text` = foreground, `--noesis-muted` = muted-fg
  - `--noesis-grid`/`--noesis-border` = border
  - `--noesis-surface` = surface, `--noesis-background: transparent`
  - `--noesis-radius: 4px`, `--noesis-font-size: 14px` (unchanged)
  - system font stack
  - `--noesis-chart-1..8` = Schematic categorical light
- New, additive tokens:
  - `--noesis-danger`, which replaces the literal `#b91c1c` in `.nd-state[role=alert]`
  - `--noesis-focus` (default = primary), used by `:focus-visible`
- No dark default; customers theme it.
- `styles.ts` is the allow-listed token file for the SDK. A unit test asserts its defaults equal `@noesis/ui/tokens` values, so the SDK does not import CSS from `packages/ui`.
- Overrides still win: `theme.ts` sets host inline custom properties. Add or keep a test that an override beats every default, including the two new tokens.
- Budget: `node scripts/check-embed-size.mjs` must pass (`index.js` ≤ 150 KB, `react.js` ≤ 40 KB gzip). Record before/after numbers. The `@noesis/ui/tokens` import via charts must tree-shake to ≤ 2 KB.
- Docs: `/docs/embed/theming` lists every `--noesis-*` token with its default, imported from the SDK constant rather than retyped.
- Release (`noesis-embed` minor bump) is not part of this phase without the user.

## 5. Per-app plan (prompt order)

Global acceptance for every route below:
- Uses `@noesis/ui` tokens/components.
- One `h1`, `<main>`, no skipped heading levels.
- Visible focus ring on every Tab stop (2 px `--ring`, offset 2).
- Targets ≥ 24 px (inline text links excepted).
- No overflow at 360.
- axe serious/critical 0.
- Light and dark both pass.
- Reduced motion honoured.
- Images via `next/image`.

### 5.1 Marketing (`apps/main-site`) — ui-designer + frontend

**Home `/`:**
- Dark hero band (`.dark` scope): Newsreader headline, Plex sub-copy, two CTAs.
- Live visuals:
  - **Lineage graph:** a server component lays out the CLI fixture (`tools/lineage-cli/tests/fixtures/expected/lineage.json`) with elkjs at build time and renders static SVG. Edges draw in and beam along the active path, as CSS `stroke-dashoffset`.
  - **Charts:** `@noesis/charts` option builders rendered at build time with ECharts SSR SVG (`renderer:'svg', ssr:true`). Zero client JS for hero visuals.
  - Sample data is labelled "sample data".
- Blueprint-grid backdrop.
- Product sections (Lineage, Embed, Atlas, GitQL early access, no repo link), count-up proof figures, CTA band, footer.
- Fix the audit's uneven product grid (equal-height cards, no gap at 1280).

**Product pages** `/lineage`, `/embed`, `/atlas`, `/gitql`: shared section components (feature grid, how-it-works, visual, CTA). `/about` and `/contact` get a prose layout.

**Pricing and social proof:** no invented prices, testimonials or logos (marketing-site spec: every claim traceable).
- Pricing (user decision 2026-12-04): show plan tiers **without prices** (e.g. Free / Team / Enterprise), each with features from Overview.md and a 'Contact us' or 'Early access' CTA. No numbers, testimonials or customer logos.
- Social proof uses only verifiable facts: Apache-2.0 licence, `noesis-lineage` on PyPI, `noesis-embed` on npm.

**SEO:**
- Per-page `metadata`: title, description, canonical, `openGraph`, `twitter`.
- Redesigned `/opengraph-image` (dark band, Newsreader), plus per-product `opengraph-image.tsx` under each product segment, with tokens imported from `@noesis/ui/tokens`.
- **Robots:** `robots.txt` is `Disallow: /` (LH SEO 66). Flag to the user; do not change the robots gating.

**Motion:**
- `marketing.css` only, transform/opacity only, `@media (prefers-reduced-motion: no-preference)` gate.
- Count-up renders the final number in SSR markup (no CLS, correct for no-JS).
- Motion never runs in product apps.

**Acceptance:**
- LCP ≤ 1.5 s (local) / ≤ 2.5 s (Vercel).
- CLS 0.00, TBT ≤ 100 ms.
- Transfer ≤ 300 KB per page.
- LH a11y 100, BP 100, SEO 100 except is-crawlable (flagged).
- `test:e2e:site` green.

### 5.2 Lineage viewer + render HTML — frontend (W2)

**Scope:** all of §4.3, plus:
- Toolbar (search with `/` shortcut hint, filters, layout, export) as a `PageHeader`-style bar.
- Detail panel as a `Sheet` (< 1024 px) or side panel (≥ 1024 px), with mono SQL/object names and section headings.
- Empty state on `/lineage` (open file / drag-drop zone, with the hidden input kept).
- Share page `/lineage/s/[slug]` uses the same shell.
- Dark surfaces match the other apps (audit: lineage canvas was a different near-black).

**Standalone:**
- `styles.css` imports `@noesis/ui/styles.css` with explicit `@source` (keep `source(none)`).
- Rebuild with `pnpm -F @noesis/lineage-viewer build:standalone && node scripts/sync-lineage-viewer.mjs`.
- Commit `viewer.html` + `viewer.sha256`.
- `cssMinify` stays off.
- The CLI still makes no network requests (no remote fonts or tiles; grep the built HTML for `http` origins).

**Acceptance:**
- 0 sub-24 px targets at 360 (was 32 / 31).
- axe moderate `landmark-one-main`, `page-has-heading-one` and `region` cleared.
- Node text ≥ 11 px on screen wherever text is shown.
- `uv run pytest` green, `perf.e2e` within its existing budget.
- Standalone HTML size grows ≤ 5%.

### 5.3 Embed console — frontend (W3)

**Pages:**
- `AppShell` + `Sidebar` for `/app/[slug]/**`, with the workspace switcher in the sidebar header.
- `PageHeader` on every page.
- `/app/[slug]`: onboarding checklist (datasource → dataset → dashboard → embed key). It uses only data the page already loads; with none loaded, it shows steps as links without completion state. No new queries.
- Lists (datasources, datasets, dashboards) use `DataTable` + `EmptyState` with a primary action. "Add demo data" and "New datasource" stay with the same handlers.
- `/datasources/new` "Cancel" becomes a Button (fixes the 41×20 target).
- Dataset editor and chart editor: form grid, mono SQL/column names, inline validation styling of existing errors.
- Dashboard builder: `react-grid-layout` handles and placeholder via tokens (CSS on its class names, no hex).
- `/settings/embed`: keys/origins tables. Reserve skeleton height to remove CLS 0.014.
- `/`, `/sign-in`, `/app/new` and `/cli/device|tokens` get centred-card layouts.

**Acceptance:**
- No LCP regression vs baseline; all ≤ 2.5 s.
- CLS ≤ 0.01.
- 360 px nav reachable without clipped items.
- `console.e2e`, `embed-build-dashboard.e2e` (54 selectors: do not rename), `embed-security` and `embed-sdk-security` green.

### 5.4 Atlas — frontend (W4)

**Scope:** §4.2 basemap, plus:
- `AppShell` (header only, full-bleed map).
- Filters bar as a compact toolbar with labelled selects.
- Legend card.
- Micro-market list: compare checkboxes inside ≥ 32 px label rows (fixes 44 × 16 px).
- Detail and compare panels as `Sheet` on mobile, side panel on desktop.
- Trend charts via the §4.1 theme.
- Empty state when all projects are 0: a factual reason from existing state, with no new claims; `wording.test.ts` must stay green.
- Landing `/` and `/sign-in` restyled.

**LCP ≤ 2.5 s on `/map`** (baseline 2556 ms, 1707 KB, TBT 150):
- Load `MapView` with `next/dynamic` (`ssr:false`) so the shell, panel and list paint first.
- `ReactDOM.preconnect('https://tiles.openfreemap.org')`.
- Lazy-load the ECharts trend chunk on selection.
- Preload only 2 font weights.
- Targets: initial transfer ≤ 1.2 MB, TBT ≤ 100 ms.

**Focus:** the first Tab stop had no visible ring. Add a skip link, a token ring on `.maplibregl-canvas:focus-visible` and the nav control buttons, and verify the first 30 Tab stops.

**Acceptance:** `atlas.e2e`, `atlas-perf.e2e` and `apps/web/e2e/atlas.e2e.ts` green; `data-atlas-map-ready` unchanged.

### 5.5 Docs + example host — frontend (W5)

**Docs** (`apps/web/app/docs/**`, `components/docs/*`):
- Sidebar (`docs-nav`) plus "on this page" anchors, prose max-width 72ch, Plex body.
- Code blocks: Plex Mono on `--muted`, with a copy button (client-only). No syntax-highlighting dependency this phase.
- Callouts via `Alert`. Theming page per §4.4.
- Code samples that show customer hex overrides use `no-hex: allow -- sample`.

**`examples/nextjs-host`:**
- A realistic fictional SaaS shell (nav, KPI row, embedded dashboard) in its own Tailwind setup.
- A single allow-listed brand file `app/brand.css` demonstrates customer `--noesis-*` overrides winning.
- It does not depend on `@noesis/ui`: it shows what a customer writes.

**Acceptance:** docs LH a11y/BP/SEO 100; the example builds and renders both the SDK and web-component pages.

## 6. File ownership and worktrees

**W0 runs first, alone, on `feat/ui-redesign`** (ui-designer; frontend assists). It owns:
- `packages/ui/**`, `scripts/gen-ui-tokens.mjs`, `scripts/check-no-hex.mjs` (+ tests)
- root `package.json` scripts and `.github/workflows/ci.yml`
- `pnpm-lock.yaml` during W0
- `packages/charts/src/theme.ts` (+ option builders' theme use)
- `packages/embed-sdk/src/core/styles.ts`, `theme.ts`
- the token plumbing in every app: `apps/*/app/globals.css`, `apps/*/app/layout.tsx` (fonts, ThemeScript), `apps/*/next.config.ts` (`transpilePackages` only), `apps/*/components.json`, `apps/*/app/{icon.svg,favicon.ico,apple-icon.png}`, `apps/web/components/ui.ts` (rewritten as a thin re-export of `@noesis/ui`, then frozen)
- deletion of `apps/web/app/design-preview/**` (§8)

**W0 codemod** (mechanical, so apps keep working on new tokens before redesign):

| Old | New |
|---|---|
| `text-muted` | `text-muted-foreground` |
| `bg-surface` | `bg-card` |
| `*-accent` | `*-primary` |
| `*-accent-foreground` | `*-primary-foreground` |
| `*-danger` | kept |

W0 lands, with CI green, before any worktree branches from it.

Then the parallel worktrees (`git worktree add ../noesis-wN feat/ui-<area>`), each merged back into `feat/ui-redesign`:

| WT | Owner | Owns (exclusive) | Must not touch |
|---|---|---|---|
| W1 marketing | ui-designer + frontend | `apps/main-site/**` except W0 files | everything else |
| W2 lineage | frontend | `packages/lineage-viewer/**`, `apps/web/app/lineage/**`, `tools/lineage-cli/src/noesis_lineage/viewer/**` | other `apps/web` paths |
| W3 console | frontend | `apps/web/app/{page.tsx,sign-in,app,cli}/**`, `apps/web/components/{console/**,new-workspace-form.tsx,sign-in-form.tsx,workspace-switcher.tsx}` | `docs/**`, `lineage/**` |
| W4 atlas | frontend | `apps/atlas/**` except W0 files | `packages/charts` |
| W5 docs+example | frontend | `apps/web/app/docs/**`, `apps/web/components/docs/**`, `examples/nextjs-host/**` | console/lineage |

Rules:
- Need a new shared component or token? Open a small PR to `packages/ui` on `feat/ui-redesign` (ui-designer only). Worktrees rebase and never edit `packages/ui` directly.
- `pnpm-lock.yaml` changes are reserved to W0 or that same PR. Worktrees add no dependencies.
- E2E specs: a worktree may edit only the selectors for its own routes.
- Serialise merges in table order (W1 → W5) and run the full gates after each merge.

**Agent split:**
- ui-designer: W0 tokens/components, W1 visual design.
- frontend: W2–W5 implementation.
- visual-qa: audits.
- qa-engineer: test gates.
- security-reviewer: not mandatory (no listed triggers), but recommended for the CSP-adjacent Atlas `transformStyle` and the `next.config.ts` edits.
- code-reviewer: APPROVE before the phase merge.

## 7. No-hard-coded-colour check (`scripts/check-no-hex.mjs`)

Same style as `check-no-string-sql.mjs`: ESM, exported pure `checkSource(file, text)` / `checkPaths`, a `main` guard, output `file:line: rule: message`, exit 1 on findings, tests in `scripts/check-no-hex.test.mjs` (run by `pnpm test:scripts`). Root script: `"check:no-hex": "node scripts/check-no-hex.mjs"`.

- **Default targets:** `apps`, `examples`, `packages/{ui,charts,lineage-viewer,embed-sdk}/src`.
- **Extensions:** ts, tsx, js, jsx, mjs, cjs, css, html.
- **Skipped:** `node_modules`, `.next`, `dist`, `__fixtures__`, `__snapshots__`, `*.test.*`, `*.spec.*`, `*.e2e.ts`, `*.d.ts`, and generated `viewer.html` under `tools/`.
- **Rules:**
  - `hex`: `(?<![\w&])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b` (case-insensitive). Matches preceded by `href="`, `url(#`, `id="` or `#` in a selector context are ignored.
  - `raw-color`: `rgba?(` / `hsla?(` / `oklch(` / `lab(` with a numeric first argument (`rgb(var(...))` is fine).
  - `palette-class`: Tailwind default-palette utilities, e.g. `(bg|text|border|ring|fill|stroke|outline|divide|from|via|to|decoration|caret|accent|shadow)-(white|black|slate|gray|zinc|neutral|stone|red|…|rose)(-\d{2,3})?`.
- **Allow-list (in-script `ALLOWLIST`, each with a reason):**
  - `packages/ui/src/tokens/**` (source of truth)
  - `packages/ui/src/styles/tokens.css` (generated)
  - `packages/embed-sdk/src/core/styles.ts` (SDK defaults, equality-tested)
  - `examples/nextjs-host/app/brand.css` (fictional customer brand)
- **Inline escape:** `no-hex: allow -- <reason>` on the line or the line above.
- **Enforcement:** W0 adds the script in report mode in CI (`--report`, exit 0). The final gate switches CI to enforcing. The exit gate requires 0 findings in `apps/*`.

## 8. Removal of `apps/web/app/design-preview`

In W0, after `packages/ui/src/tokens/tokens.ts` is populated from `schematic/tokens.ts`, plus the map group from `cartograph/tokens.ts`:
- Delete the whole directory.
- Grep confirms no references outside `docs/` and `prompts/`.
- Update direction.md's preview table to "removed in <commit>".

The screenshots under `.design-artifacts/` remain the record.

## 9. Verification plan and risks

| Layer | What |
|---|---|
| Unit (Vitest) | `tokens.test.ts` (all direction.md contrast pairs ≥ thresholds, CVD ΔE, ramp monotonic L*, §4.2 choropleth composite); `gen-ui-tokens --check`; charts `resolveTheme` with token vars and fallbacks; SDK defaults equal tokens and overrides win; lineage `flow.test.ts` edge styles use vars; `basemap.ts` recolour pure tests; `use-reduced-motion`; layout primitives render landmarks/roles (Testing Library) |
| Scripts | `pnpm test:scripts` (incl. `check-no-hex.test.mjs`, `gen-ui-tokens.test.mjs`); `pnpm check:no-hex` (0 in `apps/*`); `node scripts/sync-lineage-viewer.mjs --check`; `node scripts/check-embed-size.mjs` |
| E2E | `pnpm test:e2e`, `test:e2e:site`, `pnpm -F atlas test:e2e`, all green; plus a new reduced-motion + dark-class smoke per app (theme toggle persists, no hydration warning) |
| Python | `cd tools/lineage-cli && uv run pytest` |
| Visual QA | After step 5, visual-qa re-runs the baseline method (same routes, widths 360/768/1280/1600, both schemes, reduced motion) → `docs/design/audit-after.md` with a before/after table per route, including the NOT MEASURED items now reachable (loaded lineage, `/map` with local fixture data, 404/loading/error pages, first 30 Tab stops) |
| Lighthouse (desktop) | P1: a11y 100, BP 100, SEO 100 (main-site is-crawlable excepted until the user decides), Performance ≥ 95. P1/P2: LCP ≤ 2.5 s (incl. `/map`), CLS ≤ 0.1 (marketing 0.00), TBT ≤ 200 ms |
| Gates | `pnpm lint && pnpm typecheck && pnpm test` green; Vercel previews for `noesis-site`, `noesis-web`, `noesis-atlas`, `noesis-nextjs-host` approved by the user |

**Risks and mitigations:**

1. **Token rename collision.** Old `--muted` was a text colour; new `--muted` is a surface, so it is low-contrast if half-migrated. Mitigation: W0's atomic codemod plus palette reset plus `check-no-hex`.
2. **Lineage drift check.** CSS changes alter `viewer.html` bytes. Mitigation: W2 always re-syncs; CI `--check`.
3. **Embed budget.** Mitigation: pure tokens module, measured before/after; SDK never imports `lucide-react`/`radix-ui`.
4. **`/map` LCP stays network-bound on Vercel.** Mitigation: dynamic import plus preconnect; if still > 2.5 s, report the measured trace rather than tuning tiles (out of scope).
5. **Warm basemap vs blue ramp contrast.** Mitigation: the §4.2 test with a defined fallback.
6. **Marketing motion and visuals hurting LCP/TBT.** Mitigation: SSR SVG visuals, CSS-only motion, reduced-motion off.
7. **E2E selector churn** in `embed-build-dashboard` (54 selectors). Mitigation: keep test ids and labels; role/testid only.
8. **shadcn MCP unavailable.** Mitigation: pinned CLI fallback.
9. **Theme toggle FOUC/hydration.** Mitigation: pre-paint script plus `suppressHydrationWarning`.

**User decisions (2026-12-04):**
- (a) Pricing: plan tiers without prices (see §5.1).
- (b) Theme toggle: yes (System/Light/Dark), the spec default, not contested.
- (c) robots.txt on main-site stays `Disallow: /` until launch (Phase 5). Only design changes ship.
- (d) `noesis-embed` release: decided at phase end. Build and test now, ask again before anything is published.
