# Spec: Noesis Brand Restructure & Studio Website (Phase 5.1)

> Status: DRAFT — awaiting user approval
> Date: 2026-12-07
> Inputs: `CLAUDE.md`, `docs/handoffs/INDEX.md`, `docs/handoffs/phase-4.5-handoff.md`, `docs/handoffs/phase-5-handoff.md`, `noesis-brand-addon/docs/brand/brand-architecture.md`, `noesis-brand-addon/docs/products/*.md`, `docs/design/direction.md`, `docs/brand/url-inventory-before.md`.

---

## 1. Summary & Decisions Requiring Approval

Noesis transitions from a single-framing data-visualisation suite ("Noesis Lineage", "Noesis Embed", "Noesis Atlas") into a **multi-product studio** (**Noesis** — *"Clarity, built."*), using the endorsed brand pattern **`<Product> by Noesis`** across four families (**Data**, **Geo**, **Developer & AI**, **Cloud**).

### Decisions to approve before Step 2
1. **Atlas & Terra split (`brand-architecture.md` §5):**
   - **Recommended:** Keep both as separate products with an explicit boundary.
     - **Atlas by Noesis** (`live`): the map application people use (explore markets, compare micro-markets, export decks/CSVs). Product page displays **"Data by Terra"**.
     - **Terra by Noesis** (`early-access`): the underlying data platform (versioned, provenance-tracked layers and rule-based site-suitability scoring, exposed as layers in Atlas and as a vector-tile/scoring API). Product page displays **"Powers Atlas"**.
   - **Alternative:** Merge Terra into Atlas as "Atlas Data".
2. **Product statuses (7 products from `docs/products/*.md`):**
   - Phase 5 handoff marks Lineage, Embed, and Atlas MMR as launched (none marked beta).
   - **Lineage** (`data`, open source): **`live`**
   - **Embed** (`data`): **`live`**
   - **Atlas** (`geo`): **`live`**
   - **Terra** (`geo`): **`early-access`**
   - **Patchwire** (`developer-ai`): **`early-access`**
   - **Tandem** (`developer-ai`): **`early-access`**
   - **Nook** (`cloud`): **`early-access`**
3. **Existing `/gitql` route:**
   - Currently indexed at `https://noesis-site.vercel.app/gitql` (`url-inventory-before.md`), but GitQL is not among the 7 products in `docs/products/*.md` (and Phase 5.1 exit gate requires all 7 products generated from the registry with no hard-coded product lists).
   - **Recommended:** Remove hard-coded `gitql` from marketing content and configure a **301 redirect** `/gitql` → `/products` (or `/open-source`) so existing links/SEO do not 404.
   - **Alternative:** Add a `docs/products/gitql.md` brief and keep GitQL as an 8th product (`early-access` under `developer-ai`).
4. **Billing display copy (`packages/shared/src/billing.ts`):**
   - Razorpay plan IDs, slugs (`free`, `starter`, `growth`, `atlas`, `all`), prices, and limits stay **untouched**.
   - Proposed display-copy edits (ask before changing):
     - `PLAN_DEFINITIONS.all.tagline`: `"Embed Growth plus Noesis Atlas MMR in one workspace subscription."` → `"Embed Growth plus Atlas MMR in one workspace subscription."`
     - `PLAN_DEFINITIONS.all.name`: Keep `"Noesis Suite"` (matches studio master brand), or rename to `"Data + Geo Bundle"`? **Recommended: keep `"Noesis Suite"`.**
     - `Powered by Noesis` badge in `packages/embed-sdk` and billing UI: already uses the master studio brand (`Noesis`); **no change to `packages/embed-sdk` and no SDK version bump**.
5. **About page founder note & Contact / SMTP email:**
   - `/about` will include a clearly marked placeholder section for the founder note until you provide final copy.
   - Confirmation emails on waitlist signup will be skipped unless `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` are configured on `noesis-site` (matching the existing `nodemailer` pattern in `apps/web`).
6. **Waitlist admin view access rule (`apps/web`):**
   - Step 5.4 specifies an owner-only server-rendered waitlist view in `apps/web`. Since `noesis_workspaces` is multi-tenant (any user can create a workspace and become `'owner'` of their own workspace), we should restrict the waitlist admin view to an explicit allowlist env var (`NOESIS_STUDIO_ADMIN_EMAILS`, checked alongside `role === 'owner'`) so regular SaaS customers who own a workspace cannot read Noesis studio waitlist emails.

---

## 2. Information Architecture & Sitemap (`apps/main-site`)

Marketing app: `apps/main-site` (Vercel project `noesis-site`, production origin `https://noesis-site.vercel.app`).

| Route | Generation | Content & Purpose |
|---|---|---|
| `/` | Static (`force-static`) | Studio hero (*"Clarity, built."* + *Noesis* meaning), product grid grouped by the 4 families with `<StatusBadge/>`, featured product (`Embed` or `Lineage`), 5 studio principles (`brand-architecture.md` §6), general waitlist/updates CTA, footer |
| `/products` | Static | All 7 products generated from registry; client-side filter by family (`All`, `Data`, `Geo`, `Developer & AI`, `Cloud`) and status (`All`, `Live`, `Beta`, `Early access`, `Exploring`) |
| `/products/[slug]` | Static (`generateStaticParams` from registry) | Product hero with `<ProductLockup/>` + `<StatusBadge/>` + family accent, problem, how it works (3 steps), key features, who it's for, trust points, related products (e.g. Atlas ↔ Terra), CTA (app/GitHub link for `live`/`beta`, inline waitlist form for `early-access`/`exploring`), optional FAQ, JSON-LD `SoftwareApplication` (for `live`/`beta`) |
| `/families/[slug]` | Static (`generateStaticParams` from families) | Family promise, accent header, and all products belonging to that family |
| `/about` | Static | What *Noesis* means, studio model, 5 shared principles, founder note (placeholder awaiting user text) |
| `/open-source` | Static | Lineage CLI + viewer and Embed SDK (`Apache-2.0`), future open-source commitments |
| `/changelog` | Static (MDX) | MDX changelog entries in `content/changelog/*.mdx` tagged by `products[]` (keeps historical notes clearly scoped to `/changelog`) |
| `/contact` | Static | Existing contact flow (`NEXT_PUBLIC_CONTACT_FORM_URL` / `NEXT_PUBLIC_CONTACT_EMAIL` / GitHub issues fallback), updated studio copy |
| `/legal/terms` | Static | Existing terms updated to `"<Product> by Noesis"` |
| `/legal/privacy` | Static | Existing DPDP Act 2023 notice updated with `"<Product> by Noesis"` + waitlist data-collection disclosure |
| `/legal/acceptable-use` | Static | Existing policy updated |
| `/legal/atlas-data` | Static | Updated `"Atlas by Noesis"` (formerly `"Noesis Atlas"`) |
| `/pricing` *(optional / or section on `/products` & `/`)* | Static | Live products' real INR plans from `@noesis/shared` `PLAN_DEFINITIONS`; early-access products show *"Free during early access"* + waitlist link |
| `/api/waitlist` | Node.js route handler | `POST` waitlist intake (Zod validated, RLS-locked `noesis_waitlist` insert via service role) |
| `/sitemap.xml` | Dynamic/Static metadata route | Generated from `FAMILIES`, `PRODUCTS`, static routes, and `/changelog` (19+ URLs vs 11 before — zero drop in indexed pages) |
| `/robots.txt` | Metadata route | Production: `Allow: /` + sitemap URL; Preview/dev: `Disallow: /` |
| `opengraph-image`, `products/[slug]/opengraph-image` | `next/og` (`force-static`) | Studio default card + per-product OG image generated from registry with family accent |

### Navigation & Footer
- **Header (`SiteHeader`):**
  - Left: `<NoesisMark />` + `Noesis` wordmark linking to `/`
  - Primary nav: **Products** (accessible keyboard-navigable mega-menu grouped by the 4 families, auto-generated from the registry), **About** (`/about`), **Open source** (`/open-source`), **Changelog** (`/changelog`)
  - Right: `<ThemeToggle />`, **Sign in** (`WEB_APP_URL/sign-in` or `WEB_APP_URL/app`)
  - Mobile: accessible drawer/disclosure menu grouping products by family + top-level links
- **Footer (`SiteFooter`):**
  - Studio lockup + *"Clarity, built."* + *"Noesis (Greek): pure understanding."*
  - **Products** grouped by family (auto-generated from the registry — zero hard-coded product lists)
  - **Studio:** About, Open source, Changelog, Contact
  - **Resources:** Embed docs, Lineage viewer, Atlas app, GitHub
  - **Legal:** Terms, Privacy, Acceptable Use, Atlas Data Licenses

---

## 3. Redirect Map (301 Permanent)

Configured in `apps/main-site/next.config.ts` (`redirects()` with `permanent: true` → HTTP 301/308; wait: Next.js `permanent: true` emits `308` by default, so to guarantee exact **301** as requested in Step 3, we can use `statusCode: 301` in `next.config.ts` `redirects()` or `vercel.json` `redirects` with `"statusCode": 301`!).

| Old URL | New URL | Status |
|---|---|---|
| `/lineage` | `/products/lineage` | `301` |
| `/embed` | `/products/embed` | `301` |
| `/atlas` | `/products/atlas` | `301` |
| `/gitql` | `/products` *(pending approval in §1.3)* | `301` |

All other existing URLs (`/`, `/about`, `/contact`, `/legal/terms`, `/legal/privacy`, `/legal/acceptable-use`, `/legal/atlas-data`) remain **200** at their exact paths.

---

## 4. Content Model & Product Registry (Step 2)

Single source of truth so adding a new product requires only adding `apps/main-site/content/products/<slug>.mdx`.

### 4.1 Zod Schemas (`packages/shared/src/brand.ts`, exported from `@noesis/shared`)
- `FamilySlug`: `z.enum(['data', 'geo', 'developer-ai', 'cloud'])` (or string slug validated against `families/*.mdx` at load/build time so new families can also be added via MDX without code edits!)
  - Let's make `FamilyFrontmatterSchema`:
    `slug` (kebab-case), `name`, `promise`, `order` (int), `accentToken` (`'family-data' | 'family-geo' | 'family-dev' | 'family-cloud'` or string).
- `ProductStatusSchema`: `z.enum(['live', 'beta', 'early-access', 'exploring'])`
- `ProductCtaSchema`:
  - App / link CTA: `{ label: string, href: string, external?: boolean }`
  - Waitlist CTA: `{ label: string, waitlist: true }`
  - (`z.union` / `z.discriminatedUnion` or strict object ensuring either `href` or `waitlist: true` is present)
- `ProductFrontmatterSchema`:
  - `slug`: `z.string().regex(/^[a-z0-9-]+$/)` (must match filename)
  - `name`: `z.string().min(1)`
  - `family`: `z.string().min(1)` (validated against loaded family slugs — build fails on unknown family)
  - `status`: `ProductStatusSchema`
  - `oneLiner`: `z.string().min(1)`
  - `headline`: `z.string().min(1)`
  - `problem`: `z.string().min(1)`
  - `steps`: `z.tuple([StepSchema, StepSchema, StepSchema])` (exactly 3 steps: `{ title, body }`)
  - `features`: `z.array(FeatureSchema).min(1)` (`{ icon?, title, body }`)
  - `audience`: `z.string().min(1)`
  - `trustPoints`: `z.array(z.string().min(1)).default([])`
  - `cta`: `ProductCtaSchema`
  - `secondaryCta?`: `ProductCtaSchema`
  - `appUrl?`: `z.string().url()`
  - `githubUrl?`: `z.string().url()`
  - `openSource?`: `z.boolean().default(false)`
  - `related`: `z.array(z.string()).default([])` (validated against loaded product slugs)
  - `relationshipNote?`: `z.string()` (e.g., `"Data by Terra"` / `"Powers Atlas"`)
  - `order`: `z.number().int()`
  - `accentFrom`: `z.string()` (must match `family`, validated so `accentFrom === family`)
  - `faq?`: `z.array(z.object({ q: z.string(), a: z.string() }))`
- `ChangelogFrontmatterSchema`:
  - `slug`, `title`, `date` (`YYYY-MM-DD`), `summary`, `products` (`string[]` validated against product slugs)

### 4.2 Content Files (`apps/main-site/content/`)
- `content/families/`:
  - `data.mdx` (order 1) — *Data* — "Understand your data and share it clearly"
  - `geo.mdx` (order 2) — *Geo* — "Understand places and markets"
  - `developer-ai.mdx` (order 3) — *Developer & AI* — "Keep code and agents reliable, together"
  - `cloud.mdx` (order 4) — *Cloud* — "Run small software without the overhead"
- `content/products/` (7 files seeded strictly from `docs/products/*.md`, excluding all "Do not publish" items):
  1. `lineage.mdx` (`data`, `live`, `openSource: true`, order 1)
  2. `embed.mdx` (`data`, `live`, order 2)
  3. `atlas.mdx` (`geo`, `live`, `related: ['terra']`, order 3)
  4. `terra.mdx` (`geo`, `early-access`, `related: ['atlas']`, order 4)
  5. `patchwire.mdx` (`developer-ai`, `early-access`, order 5)
  6. `tandem.mdx` (`developer-ai`, `early-access`, order 6)
  7. `nook.mdx` (`cloud`, `early-access`, order 7)
- `content/changelog/`:
  - Initial MDX entry announcing *"Noesis is now a product studio"* (plus brief historical notes).
- Registry loader (`apps/main-site/lib/registry.ts`):
  - Reads `content/families/*.mdx`, `content/products/*.mdx`, `content/changelog/*.mdx` via `node:fs` + `gray-matter` + MDX compilation (`next-mdx-remote/rsc` or `mdx-bundler` / `@next/mdx`), validates with `@noesis/shared` Zod schemas, asserts every `product.family` and `product.accentFrom` matches a loaded family, asserts every `product.related` exists, and fails the build/tests if any check fails.

---

## 5. Brand System & Components (`packages/ui/brand/` & Tokens)

Reuse the Phase 4.5 **Schematic** design system (`packages/ui/src/tokens/tokens.ts`, `tokens.css`) and **Newsreader + IBM Plex Sans/Mono** marketing layer. Never invent a second design system.

### 5.1 Tokens (`packages/ui/src/tokens/tokens.ts` → `gen-ui-tokens.mjs`)
Add 4 family accent hues in both light and dark modes with WCAG AA (>= 4.5:1 text / >= 3:1 UI boundary) contrast-checked foregrounds and subtle surface tints:
- `family-data` (Cobalt — inherits Schematic primary `#1F4FD1` / dark `#6F9BFF`)
- `family-geo` (Cartograph Deep Teal `#0D6B5B` / dark `#4FBFA4` — connects naturally to Atlas's Cartograph palette)
- `family-developer-ai` (Amber/Copper `#B45309` / dark `#F0A24A` — aligns with Schematic's `highlight` hue)
- `family-cloud` (Slate Violet `#5B46C8` / dark `#9E8FFF` — distinct 4th hue for Cloud/Nook)
All hex colors stay exclusively inside `packages/ui/src/tokens/tokens.ts` so `node scripts/check-no-hex.mjs` remains at 0 findings.

### 5.2 Brand Components (`packages/ui/src/brand/` + SVGs in `packages/ui/brand/`)
1. **Master mark (`packages/ui/brand/noesis-mark.svg` + `<NoesisMark />`):**
   - Geometric N-path mark (works crisply at 16 px, 24 px, 32 px), plus `<NoesisWordmark />` (`NoesisMark` + `Noesis`).
2. **`<ProductLockup slug="..." name="..." family="..." />`:**
   - Renders `<ProductIcon slug={slug} family={family} />` + product `name` + muted `"by Noesis"` endorsement. One component for all 7+ products; adding a new product needs zero design work.
3. **`<ProductIcon slug="..." family="..." />`:**
   - Consistent 24×24 geometric SVG system (2 px stroke, round caps/joins, 4 px corner rules on 2 px grid) tinted by family accent (`--family-<slug>`). Includes distinct geometric glyphs for `lineage`, `embed`, `atlas`, `terra`, `patchwire`, `tandem`, `nook`, plus a geometric fallback glyph for newly added products.
4. **`<StatusBadge status="live | beta | early-access | exploring" />`:**
   - Single status badge component used across product cards, hero, mega-menu, `/products`, and `/products/[slug]`.
5. **Cross-app footer/header brand strip (`<AppBrandHeader />` / `<AppBrandFooter />`):**
   - Shared in `@noesis/ui/brand` for `apps/web` (console, `/lineage`, `/docs`) and `apps/atlas`, providing `<ProductLockup />` + `"All Noesis products"` link back to `https://noesis-site.vercel.app`.

---

## 6. Complete Rename Audit List (`apps/*`, `packages/*`, `tools/*`, `examples/*`, `docs/*`)

### 6.1 `apps/main-site` (rebuilt via registry)
- `app/layout.tsx`: update default title (`Noesis — Clarity, built.`), description (studio framing, no "Data visualisation products: Noesis Lineage, Noesis Embed, Noesis Atlas and GitQL").
- `app/page.tsx`, `app/opengraph-image.tsx`: studio hero & metadata.
- `app/lineage/`, `app/embed/`, `app/atlas/`, `app/gitql/`: replaced by `app/products/[slug]/` + 301 redirects.
- `app/about/page.tsx`, `app/contact/page.tsx`: studio copy + `"<Product> by Noesis"`.
- `app/legal/terms/page.tsx`: `"Noesis Embed"` → `"Embed by Noesis"`, `"Lineage sharing"` → `"Lineage by Noesis sharing"`, `"Noesis Atlas"` → `"Atlas by Noesis"`, `"Noesis Lineage CLI"` → `"Lineage by Noesis CLI"`.
- `app/legal/privacy/page.tsx`: `"Noesis Embed"` → `"Embed by Noesis"`, add waitlist data processing notice.
- `app/legal/atlas-data/page.tsx`: `"Noesis Atlas"` → `"Atlas by Noesis"` (title, lead, body, metadata).
- `components/`: replace `marketing.ts` / `product-card.tsx` / `site-header.tsx` / `site-footer.tsx` / `plans.tsx` with registry-driven components.

### 6.2 `apps/web` (Embed console, `/lineage` viewer, `/docs/*`)
- `app/layout.tsx`: update description (`"Focused software tools by Noesis: Lineage, Embed, Atlas, and more."`).
- `app/page.tsx`, `app/sign-in/page.tsx`, `components/console/centered-card.tsx`, `app/app/[slug]/layout.tsx`: use `<NoesisMark />` / `<ProductLockup />` for Embed + `"All Noesis products"` link to `https://noesis-site.vercel.app` (preserve existing `data-testid` and auth behaviour).
- `app/lineage/page.tsx`, `app/lineage/lineage-file-viewer.tsx`, `app/lineage/lineage-header.tsx`: `"Noesis Lineage"` → `"Lineage by Noesis"` lockup + `"All Noesis products"` link.
- `app/docs/layout.tsx`, `components/docs/docs-nav.tsx`: `"Noesis Lineage CLI"` → `"Lineage CLI"`, `"Noesis Atlas"` → `"Atlas"`, header link back to studio site.
- `app/docs/lineage/page.tsx`: `"Noesis Lineage CLI"` → `"Lineage by Noesis CLI"`.
- `app/docs/embed/page.tsx`: `"Noesis Embed"` → `"Embed by Noesis"`.
- `app/docs/atlas/page.tsx`: `"Noesis Atlas"` → `"Atlas by Noesis"`.
- `app/docs/embed/plans/page.tsx` & `components/console/billing-settings.tsx`: keep `"Powered by Noesis"` (master brand); update any `"Noesis Atlas"` mentions if present.
- `lib/server/ai/dashboard-generator.ts`: `"Noesis Embed"` → `"Embed by Noesis"`.
- `lib/server/reports/mailer.ts` & `pdf-renderer.ts`: keep structure & sender address (`Noesis Reports`), update body/header lockup if needed without changing email template structure.
- `lib/server/billing/manual-upi.ts`: keep `"Noesis Analytics"` / `[Noesis Billing]` / `[Noesis]` as studio billing identity unless user requests otherwise.
- `app/cli/device/page.tsx`, `app/cli/tokens/page.tsx`: `"Noesis CLI"` → `"Lineage by Noesis CLI"` (or `"Noesis CLI"`).

### 6.3 `apps/atlas`
- `app/layout.tsx`: `title: 'Atlas by Noesis'`
- `app/page.tsx`: `"Noesis Atlas"` → `<ProductLockup slug="atlas" />` + `"All Noesis products"` link; update e2e selectors if needed (`apps/atlas/e2e/atlas*.e2e.ts`).
- `app/sign-in/page.tsx`: `"Sign in to Noesis Atlas"` → `"Sign in to Atlas by Noesis"`.
- `components/brand.tsx`: render `<ProductLockup slug="atlas" />` + link to `https://noesis-site.vercel.app` / footer `"All Noesis products"`.
- `components/atlas/atlas-app.tsx`: PNG export footer `"Noesis Atlas (...)"` → `"Atlas by Noesis (...)"`.
- `lib/server/alerts-evaluator.ts` & `alerts-evaluator.test.ts`: keep sender address structure; display name `"Atlas by Noesis"` and subject `[Atlas by Noesis Alert]` (or keep `[Noesis Atlas Alert]`? — wait: Step 6 says *"Transactional emails, invoices and in-app notices: update the brand name only; keep sender addresses and templates' structure."* So display name `"Atlas by Noesis <${user}>"` and subject `[Atlas by Noesis Alert] ${args.marketName}`, keeping `user` email address unchanged; update `alerts-evaluator.test.ts` to match).
- Keep internal HTTP User-Agent `NoesisAtlas/0.1` (`lib/ingest/http.ts`) and cron `NoesisAtlasBuild/0.1` unchanged (not user-facing brand copy, avoids breaking allowlists/tests).

### 6.4 `packages/*`, `tools/*`, `examples/*`
- `packages/embed-sdk`: **NO brand change, NO SDK publish.** Existing `"Powered by Noesis"` free-plan badge (`DashboardView.tsx`) already matches the master studio brand.
- `packages/lineage-viewer`: `viewer.html` `<title>Lineage by Noesis</title>` (synced to `tools/lineage-cli` via `scripts/sync-lineage-viewer.mjs`).
- `packages/shared/src/billing.ts`: `PLAN_DEFINITIONS.all.tagline` (subject to §1.4 approval).
- `tools/lineage-cli`: `NOTICE` & `cli.py` docstring `"Noesis Lineage"` → `"Lineage by Noesis"`; `tests/fixtures/legacy.sql` comment.
- `examples/nextjs-host`: update README/title/copy from `"Noesis embed"` → `"Embed by Noesis"` (leave `"powered by Noesis"` demo text as master brand).

### 6.5 Docs (outside `docs/handoffs/` and `docs/specs/` historical logs)
- Copy `noesis-brand-addon/docs/brand/brand-architecture.md` → `docs/brand/brand-architecture.md`
- Copy `noesis-brand-addon/docs/products/*.md` → `docs/products/*.md`
- Copy `noesis-brand-addon/prompts/phase-5.1-brand-and-website.md` → `prompts/phase-5.1-brand-and-website.md`
- Update `Overview.md`: rewrite to studio structure (`Noesis — Clarity, built.`), 4 families, all 7 products with status.
- Update `CLAUDE.md`: update product list at top to studio framing + 7 products (and `apps/main-site` description).
- Update `TechnicalArchitecture.md` §1: update product map and names to `<Product> by Noesis` + studio products.

---

## 7. Waitlist Architecture (Step 5)

1. **Migration (`supabase/migrations/20261207000100_noesis_waitlist.sql`):**
   - Table `public.noesis_waitlist`:
     - `id uuid primary key default gen_random_uuid()`
     - `product_slug text not null`
     - `email text not null`
     - `name text`
     - `company text`
     - `role text`
     - `source text`
     - `consent boolean not null`
     - `created_at timestamptz not null default now()`
     - `unique (product_slug, email)`
   - `alter table public.noesis_waitlist enable row level security;`
   - **No client RLS policies** (server-only access via `service_role`).
   - `revoke all on table public.noesis_waitlist from anon, authenticated;`
   - Passes `scripts/check-migrations.mjs` (`noesis_` prefix + RLS check).
   - Pushed to **dev** (`Rushil-dev`) first and verified with RLS/anon tests; production push only after approval.
2. **Route handler (`apps/main-site/app/api/waitlist/route.ts`):**
   - Runtime: `nodejs`.
   - Validates JSON body with Zod (`productSlug`, `email` normalized lowercase, optional `name`, `company`, `role`, `source`, `consent: z.literal(true)`, optional honeypot `website` which if non-empty returns silent 200 without DB insert).
   - Checks `productSlug` exists in the product registry AND `status` is `'early-access'` or `'exploring'` (returns `400` otherwise).
   - Per-IP rate limit (HMAC-hashed IP via `NOESIS_RATE_LIMIT_IP_SECRET`, using existing `noesis_rate_limits` or in-memory/DB limiter matching `apps/web`).
   - Inserts into `noesis_waitlist` via server-only Supabase service client with `upsert(..., { onConflict: 'product_slug,email', ignoreDuplicates: true })` so duplicate signups are idempotent (`200 { ok: true, alreadyJoined: boolean }`).
   - Confirmation message rendered inline in the form UI. Optional confirmation email only if `SMTP_HOST` is configured (skipped otherwise, noted in handoff).
3. **Admin view (`apps/web/app/app/waitlist/page.tsx` or `/app/[slug]/settings/waitlist`):**
   - Server-rendered page in `apps/web` checking authenticated user session (`createServerSupabase()`), explicit `owner` role membership in `noesis_workspace_members`, AND explicit studio admin check (`NOESIS_STUDIO_ADMIN_EMAILS` env var, fail-closed if unset) before reading `noesis_waitlist` via `createServiceClient()`.
   - Displays counts and submissions grouped by `product_slug`.

---

## 8. Rollout & Rollback Plan

1. **Branch:** Create `feat/brand-website` from `main` (`5906b11`). Merge `noesis-brand-addon/` files into `docs/brand/`, `docs/products/`, and `prompts/`.
2. **Database (dev first):** Apply `20261207000100_noesis_waitlist.sql` to `Rushil-dev` (`supabase db push`) and run RLS/anon verification tests.
3. **Build & Test locally:**
   - Registry schema tests, waitlist API tests, extensibility fixture test (adding a dummy `.mdx` updates nav, grid, sitemap, and `/products/<dummy>`).
   - `pnpm lint && pnpm typecheck && pnpm test`
   - `node scripts/check-no-hex.mjs && node scripts/gen-ui-tokens.mjs --check && node scripts/sync-lineage-viewer.mjs --check && node scripts/check-migrations.mjs`
   - Playwright e2e (`home → product → waitlist`, mega-menu keyboard nav, 375/768/1440 light & dark visual QA, LCP < 2.5 s, CLS < 0.1 via chrome-devtools / Playwright).
4. **Vercel Preview Deploy:**
   - Configure `SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `NOESIS_RATE_LIMIT_IP_SECRET` on `noesis-site` Preview (and Production before prod deploy).
   - Deploy `noesis-site`, `noesis-web`, and `noesis-atlas` previews from `feat/brand-website`.
   - Run scripted URL check against `noesis-site` preview verifying every URL in `docs/brand/url-inventory-before.md` returns `200` or `301` to a live page, plus sitemap comparison and waitlist e2e.
   - Verify sign-in, checkout/billing, and existing subscriptions on `noesis-web` preview (test mode).
5. **User Approval Gate:** Present preview URLs, visual QA screenshots, review verdicts (`code-reviewer` APPROVE, `security-reviewer` PASS), changelog entry, and announcement draft (`"Noesis is now a product studio"`). Wait for explicit user approval.
6. **Production Deploy & Verification:**
   - Merge `feat/brand-website` → `main` (or run `vercel --prod` after production `supabase db push` approval).
   - Re-run URL inventory check (200/301), sitemap comparison, and smoke tests for sign-in, billing, and waitlist on production.
7. **Rollback Plan:**
   - If any regression appears after production deploy, trigger **Vercel Instant Rollback** on `noesis-site` (and `noesis-web`/`noesis-atlas` if needed) to the previous Ready production deployment (`dpl_4GqQpbN2719RMhbGknLxvDMcEfDa` for `noesis-site`). The `noesis_waitlist` table is purely additive and non-breaking, so no destructive DB rollback is required.

---

## 9. File Ownership per Agent (Parallelizable Streams)

| Agent / Role | Owned Files |
|---|---|
| **architect** | `docs/brand/url-inventory-before.md`, `docs/specs/brand-website.md`, `docs/brand/brand-architecture.md`, `docs/products/*.md`, `prompts/phase-5.1-brand-and-website.md` |
| **db-engineer** | `supabase/migrations/20261207000100_noesis_waitlist.sql`, `packages/db/src/types.ts` (regenerated), `tests/rls/src/waitlist.test.ts` |
| **shared / brand-system** | `packages/shared/src/brand.ts` (+ tests), `packages/shared/src/index.ts`, `packages/shared/src/billing.ts` (approved copy only), `packages/ui/src/tokens/tokens.ts`, `packages/ui/src/styles/tokens.css`, `packages/ui/brand/*.svg`, `packages/ui/src/brand/*` |
| **frontend (marketing)** | `apps/main-site/content/{families,products,changelog}/*.mdx`, `apps/main-site/lib/registry.ts`, `apps/main-site/components/*`, `apps/main-site/app/**`, `apps/main-site/next.config.ts` |
| **fullstack (waitlist + cross-app)** | `apps/main-site/app/api/waitlist/route.ts`, `apps/web/**` (brand lockups, docs, waitlist admin page), `apps/atlas/**` (brand lockups, alert display name), `packages/lineage-viewer/**`, `tools/lineage-cli/**`, `examples/nextjs-host/**`, `Overview.md`, `CLAUDE.md`, `TechnicalArchitecture.md` |
| **qa-engineer** | `apps/main-site/e2e/**`, registry extensibility fixture test, waitlist route tests, URL inventory 200/301 check script, visual QA screenshots (375/768/1440 light & dark), LCP/CLS measurements |
| **security-reviewer** | Audit of `20261207000100_noesis_waitlist.sql`, `POST /api/waitlist`, waitlist admin view auth/role check, and CSP/headers |
| **code-reviewer** | Full PR diff review prior to preview approval |
| **handoff-writer** | `docs/handoffs/phase-5.1-handoff.md`, `docs/handoffs/INDEX.md`, `prompts/phase-6-growth.md` |

