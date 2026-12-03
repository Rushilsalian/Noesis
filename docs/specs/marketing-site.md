# Spec: Noesis marketing site

> Status: DRAFT, awaiting approval · Author: architect · Date: 2026-12-03
> Inputs: `CLAUDE.md`, `purpose.md`, `prompts/marketing-site.md`, `TechnicalArchitecture.md` §2/§4, `Execution.md`, `docs/handoffs/phase-2-handoff.md` (latest in INDEX), `docs/specs/{lineage,embed-sdk}.md`, `apps/web/{app,components,lib/server/proxy-logic.ts,proxy.ts,next.config.ts,e2e,playwright.config.ts}`.
> Precondition: `main` @ `0629151` (PR #5, embed SDK, merged). Branch: `feat/marketing-site`. Note: INDEX has no Phase 3 handoff although PR #5 is merged.

## 1. Goal and non-goals
**Goal:** a public, static site in `apps/web` under `app/(marketing)` that explains Noesis and its three products, links to the Lineage viewer, Embed docs and console, and offers a way to get in touch. Every claim is traceable to `purpose.md` or an approved spec.
**Non-goals:** a stored waitlist (no DB, no migration), pricing, customer logos, testimonials, metrics, blog, CMS, analytics, i18n, a theme toggle (we follow `prefers-color-scheme`, as `globals.css` does today), and changes to `apps/atlas`.

## 2. Routes and current state
| Route | Today | After |
|---|---|---|
| `/` | `app/page.tsx`: one-line Embed pitch and a Sign in link | `(marketing)/page.tsx`: mission hero, 3 product cards, 6 principles, CTAs. Delete `app/page.tsx` (two `page.tsx` files for `/` fail the build). |
| `/lineage` | `app/lineage/page.tsx` = local-file viewer | **Conflict.** Default (Q1): the product page moves to `(marketing)/lineage/page.tsx`, the viewer moves to `app/lineage/view/page.tsx` (code unchanged), and the hero CTA "Open a lineage file" links to `/lineage/view`. `/lineage/s/[slug]` is untouched (the CLI prints that URL). |
| `/embed` | free (`/docs/embed`, `/api/v1/embed` are other paths) | Product page: multi-tenant dashboards, server-side tenant isolation, a mint plus `<NoesisDashboard getToken>` snippet taken from `docs/specs/embed-sdk.md` §6–7, links to `/docs/embed` and `/app` |
| `/atlas` | free | Product page marked "Coming soon" (Atlas is a Phase 0 skeleton). No link to the Atlas app. Licensed-data principle stated. |
| `/about` | free | Mission, why we exist, "What we are not", shared principles, open-source note (Lineage CLI and Embed SDK are Apache-2.0) |
| `/contact` | free | See §5 |

Shared chrome is `(marketing)/layout.tsx`: skip link, `<header>` with nav (Lineage, Embed, Atlas, About, Contact, "Open console" → `/app`, which the proxy already redirects to sign-in when needed), `<main id="main">`, and a `<footer>` (GitHub link, licence note). The mobile menu uses `<details>/<summary>`, so it needs no client JS. The viewer, console, docs and sign-in keep the root layout only.

## 3. Contracts and content model
- **No API, no route handlers, no `packages/shared` changes.**
- Content lives in `apps/web/content/marketing.ts` as typed `as const` objects (`mission`, `problems[3]`, `products[3]` {slug, name, summary, audience, status: 'available'|'coming-soon'}, `principles[6]`, `notList[3]`), copied verbatim or lightly edited from `purpose.md`. Snippets are in `content/snippets.ts`, copied from the specs. Pages render only from these modules, so review is one diff.
- Env (parsed with Zod in `apps/web/lib/marketing/site-config.ts`, all optional and public, none secret): `NEXT_PUBLIC_SITE_URL` (fallback `https://${VERCEL_PROJECT_PRODUCTION_URL}`, then `http://localhost:3000`), `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_FORM_URL` (https only).

## 4. Database changes
None. The stored waitlist path (`noesis_waitlist`, service-role insert, rate limit, security-reviewer) is **not** in scope unless you ask for it.

## 5. Contact approach
Static page. If `NEXT_PUBLIC_CONTACT_FORM_URL` is set, it renders a link to it (`rel="noopener noreferrer"`). If `NEXT_PUBLIC_CONTACT_EMAIL` is set, it renders a `mailto:` link. If neither is set, it renders the GitHub repository (issues) link, so there is never a placeholder. Nothing is posted to Noesis and nothing is stored or logged.

## 6. Sequence, SEO, Vercel
- **Sequence:** browser → Vercel CDN (pre-rendered HTML) → no function call. Pages export `dynamic = 'force-static'`; `next build` must list every marketing route as static (○).
- **Proxy:** today every page request runs `updateSession` (a Supabase auth round trip from syd1). Add exact marketing paths (`/`, `/lineage`, `/embed`, `/atlas`, `/about`, `/contact`, `/robots.txt`, `/sitemap.xml`, `/opengraph-image*`) to `skipsSessionRefresh` in `proxy-logic.ts`, with unit tests. `/lineage/view` and `/lineage/s/*` are unchanged. This touches the auth proxy, so security-reviewer does a short review (Q9).
- **SEO:** each page exports `metadata` (title via the existing template `%s | Noesis`, description, canonical, OG). Root layout gains `metadataBase` from site config. `app/(marketing)/opengraph-image.tsx` uses `next/og` `ImageResponse` (built into Next, no new dependency), 1200×630, text only, rendered at build. `app/sitemap.ts` lists the 6 marketing routes, `/lineage/view` and the 5 `/docs/embed*` pages. `app/robots.ts`: in production allow `/` and disallow `/app`, `/api`, `/auth`, `/cli`, `/sign-in`, `/lineage/s/`. When `VERCEL_ENV !== 'production'`, disallow everything.
- **Vercel:** runtime nodejs (no functions added), no cron, no new env secrets. Add the three public vars to `.env.example` and `scripts/verify-env.mjs` as optional. Deploy a preview with `vercel` from `feat/marketing-site`. Previews sit behind Vercel Authentication, so e2e uses the existing OIDC header. Production (`vercel --prod`) only from `main` after gates and your approval.

## 7. Quality budgets
- **Responsive and theming:** from 360 px up; light and dark via the existing CSS variables. No new colours below AA (muted `#6b7280` on white is 4.8:1).
- **Accessibility:** one `<h1>` per page, landmarks (header/nav/main/footer), a skip link, visible `:focus-visible` (already global), alt text on every image (decorative ones get `alt=""`), code blocks in `<pre><code>` with a copy button that is optional and keyboard-reachable, and `lang="en"`.
- **Performance:** Lighthouse mobile performance and accessibility ≥ 90 on `/` (target ≥ 95 on all six). LCP < 2.5 s, CLS < 0.1. First Load JS per marketing route ≤ 120 KB gz, which means no ECharts, React Flow or Supabase client on marketing pages. Images use `next/image`, are WebP/AVIF, and are ≤ 150 KB each. Fonts: `next/font` (Q6) with one family, ≤ 2 weights, `display: swap`, applied only in the marketing layout.
- **Privacy:** no third-party scripts, trackers or embeds.

## 8. Edge cases and security
- **Route clashes** (`/`, `/lineage`) fail `next build`, which catches them early. Both are resolved in §2.
- **Moved viewer:** old `/lineage` bookmarks land on the product page with the viewer CTA above the fold. `lineage-viewer.e2e.ts` must navigate to `/lineage/view`. The viewer still makes no data requests (the existing assertion stays).
- **Unpublished packages:** PyPI `noesis-lineage` was still unpublished in the Phase 1/2 handoffs, and the npm status of `@noesis/embed` is not recorded. We must not show an install command that fails (Q2).
- **No invented facts:** a unit test asserts that the content modules contain no `TODO`, `lorem`, `%` metrics or `customers` claims. "Coming soon" is allowed only on `/atlas`.
- **Security:** marketing pages read no session, no service client and no DB. External links use `noopener`. Preview builds are never indexed. A mailto address is visible to scrapers (Q3).

## 9. Test plan (qa-engineer)
| Area | Tests |
|---|---|
| Unit (Vitest) | `site-config` env parsing and fallbacks; `robots()` for prod and preview; `sitemap()` route list; `skipsSessionRefresh` new cases (`/lineage/view` and `/lineage/s/x` still refresh); the content no-placeholder lint |
| e2e smoke (`apps/web/e2e/marketing.e2e.ts`) | For each of the 6 routes: 200, a single `h1`, title matches, nav links resolve (no 404 crawl across the 6 pages plus the footer), no console errors, renders at 360 px without horizontal scroll. `/lineage` CTA → `/lineage/view` shows "Lineage viewer". `/contact` shows exactly one contact method. `/robots.txt` and `/sitemap.xml` are well formed. |
| a11y (no new dependency) | Playwright checks: landmarks present, every `img` has `alt`, every link and button has an accessible name, tab order reaches the skip link first and then the nav. Run in both `colorScheme: 'light'` and `'dark'`. Lighthouse (run ad hoc via `npx lighthouse`, not added to package.json) on local `next start` and on the preview; record the scores in the handoff. If you approve `@axe-core/playwright` (Q8), replace the hand checks with axe. |
| Regression | Existing `lineage-viewer`, `foundation` and `console` e2e pass; `pnpm lint && pnpm typecheck && pnpm test` pass. |

## 10. File ownership (disjoint)
| Agent | Files |
|---|---|
| frontend | `apps/web/app/(marketing)/**` (layout, 6 pages, `opengraph-image.tsx`), `apps/web/components/marketing/**`, `apps/web/content/**`, `apps/web/public/marketing/**`, delete `app/page.tsx`, move `app/lineage/{page,lineage-file-viewer}.tsx` → `app/lineage/view/`, `app/layout.tsx` (`metadataBase` only) |
| fullstack | `apps/web/lib/marketing/site-config.ts` + test, `apps/web/app/{sitemap,robots}.ts` + tests, `apps/web/lib/server/proxy-logic.ts` + test, `.env.example`, `scripts/verify-env.mjs` |
| qa-engineer | `apps/web/e2e/marketing*.e2e.ts`, the `/lineage/view` path edit in `apps/web/e2e/lineage-viewer.e2e.ts`, content lint test |
| security-reviewer | review of the `proxy-logic.ts` diff only |

## 11. Rule check
No conflict with rules 1–10: no Docker, Vercel static output, no DB objects, no service client, no customer DB, Lineage still uploads nothing, Atlas ingests nothing, no secrets (all three env vars are public by design). No new npm dependency (`next/og` and `next/font` ship with Next). `next/font/google` fetches at build time only and is self-hosted at runtime.

## 12. Open questions (bold = default)
- **Q1** `/lineage` clash: **product page at `/lineage`, viewer moved to `/lineage/view`**, or keep the viewer at `/lineage` and put the product content above its drop zone (one page; the viewer bundle has to be lazy-loaded to meet the perf budget).
- **Q2** Install snippets: is `noesis-lineage` on PyPI and `@noesis/embed` on npm? **If not published before merge, show "install from GitHub" with a README link instead of `pip install` / `npm install`.**
- **Q3** Contact: which email and/or form URL? **Env vars, with the GitHub issues fallback.** Is the repo `Rushilsalian/Noesis` public, and is it fine to link?
- **Q4** Atlas: **"Coming soon", no app link, contact CTA**, or link the skeleton at `noesis-atlas-peach.vercel.app`.
- **Q5** Visuals: **static WebP screenshots of the viewer (golden fixture) and the demo dashboard (synthetic tenants, labelled "sample data")**, or text only, or a live `packages/charts` demo (adds about 300 KB of JS and risks the perf budget).
- **Q6** Font: **Inter via `next/font`, marketing layout only**, or keep the current system stack (zero font bytes).
- **Q7** Site URL: **`https://noesis-web-six.vercel.app` until a custom domain exists.** Is a domain planned?
- **Q8** May we add `@axe-core/playwright` (dev only) for a11y checks? **Default: no, hand-written checks.**
- **Q9** Skip the Supabase session refresh on marketing paths for TTFB: **yes, with a security-reviewer glance**, or leave the proxy as is.
- **Q10** About page: company or legal name and team are not in `purpose.md`. **Default: omit them.**

## Revision: separate app (supersedes parts of sections 2, 6, 9, 10 and Q1, Q9)

The marketing site no longer lives in `apps/web`. It is a standalone Next.js app, `apps/main-site` (pnpm package `main-site`, private, dev port 3002, Vercel project `noesis-site`).

- **Location:** `apps/main-site` (pages at `app/`, `components/`, `content/`, `lib/site-config.ts`). All `apps/web/app/(marketing)`, `components/marketing`, `content`, `lib/marketing` paths above now refer to this app. `apps/web` is back to its pre-marketing state (original `/` Embed pitch).
- **`/lineage` no longer clashes:** `apps/web` keeps the viewer at `/lineage` (and `/lineage/s/[slug]`); main-site owns its own `/lineage` product page on a different origin. The `/lineage/view` move is dropped.
- **Cross-app links:** one constant, `WEB_APP_URL` in `lib/site-config.ts` (default `https://noesis-web-six.vercel.app`, override `NEXT_PUBLIC_WEB_APP_URL`, https only, invalid values fall back). "Open console" goes to `WEB_APP_URL/app`, "Open a lineage file" to `WEB_APP_URL/lineage`, docs to `WEB_APP_URL/docs/embed`.
- **Proxy change dropped (Q9 superseded):** main-site has no Supabase and no proxy, so no `skipsSessionRefresh` change and no security-reviewer review of it.
- **Sitemap and robots:** list and allow only main-site's own six routes. The disallow list for `/app`, `/api` etc. is not needed there. Non-production still blocks everything.
- **Env:** `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_FORM_URL`, `NEXT_PUBLIC_WEB_APP_URL` live in `apps/main-site/.env.example`; `scripts/verify-env.mjs` validates them with the same Zod rules as the runtime parser. `NEXT_PUBLIC_SITE_URL` is not used; `SITE_URL` is the constant.
- **e2e:** `apps/main-site/e2e/marketing.e2e.ts` with its own Playwright config (port 3002, no Supabase env). The `lineage-viewer.e2e.ts` path edit is reverted.
- **JS budget decision pending:** the 120 KB gz First Load JS budget in section 7 stays the target, but whether it is enforced as a CI gate for main-site is undecided. Measured values are in the build handoff.

## Approved decisions (user, 2026-12-03)

User approved the spec, set the site URL, and delegated the remaining choices ("take best picks"). Status: APPROVED.

| Q | Decision |
|---|---|
| Q1 | ~~Product page at `/lineage`; viewer moves unchanged to `/lineage/view`; `/lineage/s/[slug]` untouched~~ SUPERSEDED: separate app, no clash (see Revision) |
| Q2 | Packages not confirmed published: show "install from GitHub" with README link, no `pip install`/`npm install` claims |
| Q3 | No email supplied: use env-var form URL / mailto if set, else GitHub issues link |
| Q4 | Atlas: "Coming soon", no app link |
| Q5 | Text and CSS/SVG illustrations only; no screenshots, no live chart demo (keeps JS budget) |
| Q6 | Inter via `next/font` in the main-site root layout |
| Q7 | Site URL `https://noesis-site.vercel.app` (single constant in site config; no custom domain yet). Was `noesis.vercel.app`, changed 2026-12-03 because that alias belongs to another Vercel account |
| Q8 | No new dependency: hand-written a11y checks |
| Q9 | ~~Skip session refresh on exact marketing paths; security-reviewer must review the proxy change~~ SUPERSEDED: proxy change dropped (see Revision) |
| Q10 | Leave company/legal name and team out of About |
