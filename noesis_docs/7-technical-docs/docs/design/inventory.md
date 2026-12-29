# Phase 4.5 — Surface inventory

Written 2026-12-04 on branch `feat/ui-redesign`. Sources: `find` over `apps/*`, `examples/*` and every `package.json` with `next`/`vite`/`astro`; each `vercel.json` and `.vercel/project.json`; `vercel project ls --all`; `vercel ls <project>`; `vercel api /v9/projects/<p>/domains`; App Router `page.tsx` files; `proxy.ts` and page-level `getUser`/`redirect` checks.

Priority: **P1** public-facing · **P2** product (signed-in or product UI) · **P3** internal / example.

## 1. Vercel projects

`vercel project ls --all` lists exactly four Noesis projects (no others match `noesis`):

| Folder | Vercel project | Public domain (project domains API) | Latest Ready production deployment (`vercel ls`) | Region |
|---|---|---|---|---|
| `apps/main-site` | `noesis-site` | https://noesis-site.vercel.app | `noesis-site-3t4ixf7zh-…` | syd1 |
| `apps/web` | `noesis-web` | https://noesis-web-six.vercel.app | `noesis-kzkag3tmb-…` (two newer production builds Canceled) | syd1 |
| `apps/atlas` | `noesis-atlas` | https://noesis-atlas-peach.vercel.app | `noesis-atlas-pgwt54wwc-…` (two newer production builds Canceled) | syd1 |
| `examples/nextjs-host` (root `.vercel/project.json`) | `noesis-nextjs-host` | https://noesis-nextjs-host.vercel.app | `noesis-nextjs-host-58j6n4mvo-…` | default |

Deployment URLs ending `-rushil-salians-projects.vercel.app` sit behind Vercel Authentication; the public domains above do not. The newest deployments in `vercel ls` (Preview, about 5 minutes before this scan) were not made from this branch.

## 2. Routes per app

### apps/main-site → `noesis-site` (all static, no auth)
| Route | Auth | Priority |
|---|---|---|
| `/` | no | P1 |
| `/lineage` | no | P1 |
| `/embed` | no | P1 |
| `/atlas` | no | P1 |
| `/gitql` (added on `feat/site-gitql`, `ebbd4d7`) | no | P1 |
| `/about` | no | P1 |
| `/contact` | no | P1 |
| `/opengraph-image`, `/robots.txt`, `/sitemap.xml` | no | P1 (generated; OG image in scope) |

### apps/web → `noesis-web`
`proxy.ts` redirects signed-out users only for `/app` and `/app/*`; `/cli/*` pages check the session themselves.

| Route | Auth | Priority |
|---|---|---|
| `/` | no | P1 |
| `/sign-in` | no | P1 |
| `/lineage` (viewer: open a local lineage file) | no | P1 |
| `/lineage/s/[slug]` (shared report, `noindex`) | no (unguessable slug) | P1 |
| `/docs/embed`, `/docs/embed/quickstart`, `/docs/embed/security`, `/docs/embed/theming`, `/docs/embed/api` | no | P1 |
| `/app` | yes | P2 |
| `/app/new` | yes | P2 |
| `/app/[slug]` (workspace home / onboarding) | yes | P2 |
| `/app/[slug]/datasources`, `/new`, `/[id]` | yes | P2 |
| `/app/[slug]/datasets`, `/new`, `/[id]` | yes | P2 |
| `/app/[slug]/dashboards`, `/[id]` (builder), `/[id]/view` | yes | P2 |
| `/app/[slug]/settings/embed` (keys, origins) | yes | P2 |
| `/cli/device`, `/cli/tokens` | yes (page-level) | P2 |
| `/api/**` (38 route handlers), `/auth/callback`, `/auth/sign-out`, 2 crons | n/a | out of scope (no UI; must not change) |

### apps/atlas → `noesis-atlas`
| Route | Auth | Priority |
|---|---|---|
| `/` | no (reads the session to vary the CTA) | P1 |
| `/sign-in` | no | P1 |
| `/map` (map, layer controls, micro-market panel, trends) | yes (`proxy.ts` + page redirect) | P2 |
| `/api/v1/atlas/**` (5 handlers), `/auth/*`, 1 cron | n/a | out of scope |

Note: Atlas has 0 projects and 0 HPI rows (Phase 4 handoff), so project markers, the project list and trend charts can only be audited in empty states unless fixture data is used locally.

### examples/nextjs-host → `noesis-nextjs-host`
| Route | Auth | Priority |
|---|---|---|
| `/` | no | P3 (public example) |
| `/dashboard` (React SDK) | example-level check | P3 |
| `/web-component` | example-level check | P3 |
| `/api/noesis-token` | n/a | out of scope |

## 3. Non-app surfaces

| Surface | Source | Shipped where | Priority |
|---|---|---|---|
| Lineage self-contained HTML (`noesis-lineage render`) | `packages/lineage-viewer` (`vite.standalone.config.ts`) bundled into `tools/lineage-cli/src/noesis_lineage/viewer` | PyPI wheel `noesis-lineage` | P1 |
| Lineage viewer in-app | `packages/lineage-viewer` used by `apps/web/app/lineage` | `noesis-web` | P1 |
| Embed SDK default theme | `packages/embed-sdk/src/core/styles.ts` (`--noesis-*` custom properties, 8 chart colours) | npm `noesis-embed` | P2 |
| Chart theme | `packages/charts/src/theme.ts` | used by web, atlas, embed | P2 |
| Atlas map style | `apps/atlas/components/atlas/map-view.tsx`, `classing.ts`, `legend.tsx` | `noesis-atlas` | P2 |
| Embed docs | `apps/web/app/docs/embed/**` | `noesis-web` | P1 |
| OG image | `apps/main-site/app/opengraph-image.tsx` | `noesis-site` | P1 |
| Email templates | none in the repo (`supabase/` has only `config.jsonc` and `migrations`; auth emails are the shared project's dashboard templates, which Noesis must not change) | n/a | out of scope |
| GitQL team-server web UI | separate private repo `v500nm/gitQL` (`internal/server/ui`) | not a Noesis deployment | out of scope |

## 4. Current styling baseline (for the token work)

- Each app defines its own CSS variables in `app/globals.css` (`--background`, `--foreground`, `--muted`, `--border`, `--surface`, `--accent`, `--accent-foreground`, `--danger`) with identical indigo values, mapped through Tailwind v4 `@theme inline`. Dark mode follows `prefers-color-scheme` only (no toggle). Fonts are the system stack.
- No `packages/ui` and no `components.json` (shadcn not initialised) anywhere.
- Hex colours outside token files (count of matches per file, tests excluded): `apps/web/app/docs/embed/theming/page.tsx` 8 (documentation of SDK defaults), `apps/atlas/components/atlas/map-view.tsx` 4, `export-image.ts` 2, `chart-block.tsx` 1, `classing.ts` 1, `legend.tsx` 1, `apps/main-site/app/opengraph-image.tsx` 3, `examples/nextjs-host/app/layout.tsx` 3, `web-component/page.tsx` 1, `packages/lineage-viewer/src/flow.ts` 8, `export-image.ts` 1, `packages/charts/src/theme.ts` 23, `ChartState.tsx` 1, `packages/embed-sdk/src/core/styles.ts` 2 (the default theme itself).
