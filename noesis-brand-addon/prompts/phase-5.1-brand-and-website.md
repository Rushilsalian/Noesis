# Phase 5.1 — Noesis brand restructure and website (post-launch)

One prompt: restructure Noesis from a single data product into a multi-product studio brand, and rebuild the marketing website so new products can be added by adding one content file.

## Read first
1. `CLAUDE.md`
2. `docs/handoffs/INDEX.md` + the Phase 5 (launch) handoff and any 4.5 handoff: production URLs, domains, billing plans, env vars
3. `docs/brand/brand-architecture.md` (the target brand)
4. `docs/products/*.md` (website-ready briefs for all 7 products; full PRDs are linked in each file's `prd` field)
5. `docs/design/` (if Phase 4.5 produced a design system, reuse it; do not invent a second one)

## Ground rules
- **Website + brand only.** Do not change product apps' behaviour, APIs, auth or data. Product apps only get the brand lockup, footer and links updated.
- **No Docker.** Vercel + shared Supabase as in `CLAUDE.md`.
- **Database objects keep the `noesis_` prefix.** The only new table here is the waitlist (step 5).
- **Public copy comes from `docs/products/*.md`.** Never publish anything listed under "Do not publish" (pricing hypotheses, market sizing, competitor names, internal targets). No invented testimonials, logos, user counts or metrics.
- **Production is live with paying users.** Work on a branch; every change ships to a Vercel preview first; production deploy only after my approval. No downtime, no broken links, no change to sign-in, billing or customer data.
- **Preserve SEO and links:** every existing public URL keeps working (301 to its new home), canonical URLs set, no drop in indexed pages (compare sitemaps before/after).
- **Billing (Razorpay) stays untouched** except display names; existing subscriptions and plan IDs must not change. List any billing copy you would rename and ask first.
- Migrations go to the **dev** project first, then production via `supabase db push` only after review and my approval.
- Use the free MCP servers already configured (shadcn, magicui for marketing only, iconify, playwright, chrome-devtools, context7) and the ui-ux-pro-max skill if installed.

## Step 1 — Audit and plan (stop for approval)
1. Find the marketing app (the landing-page app under `apps/`), its Vercel project, production domain and current analytics/search setup (`vercel project ls`, `vercel domains ls`).
   Export the current production sitemap and a list of all public URLs to `docs/brand/url-inventory-before.md`.
2. List every current mention of the old brand ("Noesis Lineage", "Noesis Embed", "Noesis Atlas", old tagline, old product descriptions) across `apps/*`, `packages/*`, docs and metadata.
3. Lineage, Embed and Atlas are launched: set them to **Live** unless the Phase 5 handoff marks one as beta.
4. Write `docs/specs/brand-website.md`: sitemap (step 3), content model (step 2), components, rename list, Atlas/Terra decision (brand-architecture §5), full old→new redirect map, rollout plan (preview → production, rollback = Vercel instant rollback to the previous deployment), and file ownership per agent.

**Stop and show me the spec. Wait for approval**, especially the Atlas/Terra decision and statuses.

## Step 2 — Product registry (single source of truth)
Create a typed content layer so a new product = one new file:
- `apps/<marketing>/content/products/<slug>.mdx` per product, frontmatter validated by a Zod schema in `packages/shared/brand.ts`:
  `slug, name, family, status (live | beta | early-access | exploring), oneLiner, headline, problem, steps[3], features[], audience, trustPoints[], cta { label, href | waitlist }, appUrl?, githubUrl?, related[], order, accentFrom: family`
- `content/families/<slug>.mdx`: `slug, name, promise, order`.
- Seed from `docs/products/*.md` (7 products) and brand-architecture §3 (4 families).
- Build fails if a product references an unknown family or has an invalid status.

## Step 3 — Information architecture
| Route | Content |
|---|---|
| `/` | Studio hero (Noesis meaning + tagline), product grid grouped by family with status badges, featured product, principles (brand-architecture §6), waitlist / newsletter, footer |
| `/products` | All products; filter by family and status |
| `/products/[slug]` | Generated from the registry: hero, problem, how it works (3 steps), features, who it's for, trust points, related products, CTA (app link or waitlist), FAQ if present |
| `/families/[slug]` | Family promise + its products |
| `/about` | What *Noesis* means, the studio model, principles, founder note (ask me for the text; leave a placeholder) |
| `/open-source` | Lineage and future open-source tools |
| `/changelog` | MDX entries tagged by product |
| `/contact`, `/legal/*` | Keep existing; update brand names |

Navigation: header with a **Products** mega-menu grouped by family (auto-generated from the registry), plus About, Open source, Changelog, Sign in. Footer lists every product by family.

Redirects: old product URLs on the marketing site → `/products/<slug>` (301, in `next.config` or `vercel.json`).

## Step 4 — Brand system
- **Master mark:** Noesis wordmark + symbol (geometric, works at 16 px). Produce as SVG in `packages/ui/brand/`.
- **Product lockups:** product name + small "by Noesis", generated from one component `<ProductLockup slug="…"/>` so new products need no design work.
- **Product icons:** one consistent geometric system (same grid, stroke and corner rules), one per product, tinted by family accent.
- **Family accents:** 4 hues added to the design tokens (light and dark), with contrast-checked text pairs.
- **Status badges:** Live, Beta, Early access, Exploring as a single `<StatusBadge/>`.
- **Voice:** follow brand-architecture §7.
- Update favicons and OG defaults; generate per-product OG images with `next/og` from the registry.

## Step 5 — Waitlist (early-access products)
1. Migration `<timestamp>_noesis_waitlist.sql` (db-engineer):
   `noesis_waitlist (id uuid pk, product_slug text not null, email text not null, name text, company text, role text, source text, consent boolean not null, created_at timestamptz default now(), unique (product_slug, email))`, RLS enabled, **no client policies** (server-only), anon revoked.
2. Route handler `POST /api/waitlist`: Zod validation, product slug must exist in the registry with status early-access or exploring, consent required, honeypot field, rate limit per IP, idempotent on duplicate.
3. Confirmation message on the page; optional confirmation email only if an email provider is already configured (otherwise skip and note it in the handoff).
4. Admin view: simple server-rendered list per product in the existing console for workspace owners (read via service client with an explicit role check).

## Step 6 — Apply the brand across apps
- Rename to "<Product> by Noesis" in titles, metadata, headers, footers, emails, README files and docs (`Overview.md`, `CLAUDE.md` product list, `TechnicalArchitecture.md` §1).
- Product apps (Lineage viewer, Embed console, Atlas): shared header lockup, "All Noesis products" link back to the marketing site, consistent footer.
- Embed SDK: **no Noesis branding inside customers' embedded dashboards** except the free-plan badge if it already exists. Do not publish a new SDK version for branding alone; if a rename touches the SDK, bump a patch version and ask me first.
- Transactional emails, invoices and in-app notices: update the brand name only; keep sender addresses and templates' structure.
- Pricing page: show Live products' real plans from the existing billing config; early-access products show "Free during early access" with the waitlist.
- Update `Overview.md` to the studio structure with all 7 products and their status.

## Step 7 — Quality
- SEO: unique titles and descriptions per page, `sitemap.xml` and `robots.txt` from the registry, JSON-LD (`Organization` for Noesis; `SoftwareApplication` per Live/Beta product).
- Accessibility: WCAG 2.2 AA, keyboard mega-menu, reduced motion.
- Performance: marketing LCP < 2.5 s, CLS < 0.1 (chrome-devtools MCP).
- visual-qa: screenshots of every new route at 375 / 768 / 1440 px, light and dark.
- Tests: registry schema tests, waitlist route tests (validation, duplicate, rate limit, unknown product), e2e for home → product → waitlist.
- Prove extensibility: add a dummy product file in a test fixture and assert it appears in nav, grid, sitemap and its own page with no other code change.

## Exit gate
- [ ] Spec approved by me (Atlas/Terra decision and statuses recorded)
- [ ] All 7 products have pages generated from the registry; no hard-coded product lists remain (grep)
- [ ] No old brand names remain outside the changelog (grep for "Noesis Lineage|Noesis Embed|Noesis Atlas")
- [ ] No "Do not publish" content on any public page (grep for pricing figures and competitor names from the PRDs)
- [ ] Waitlist works end-to-end on the Vercel preview; migration passes the prefix check; RLS/anon tests pass
- [ ] Lighthouse-style targets met; visual-qa clean; all tests green
- [ ] code-reviewer APPROVE; security-reviewer PASS (waitlist route, migration)
- [ ] Every URL in `url-inventory-before.md` returns 200 or a 301 to a live page (scripted check against the preview, then production)
- [ ] Sign-in, checkout and existing subscriptions verified on preview (test mode) and smoke-tested after the production deploy
- [ ] I approve the preview before production deploy
- [ ] Changelog entry and announcement draft ("Noesis is now a product studio") written for my review

## Handoff (required)
Run **handoff-writer** → `docs/handoffs/phase-5.1-handoff.md`. Include: final sitemap, registry schema, how to add a product (step-by-step), statuses chosen, Atlas/Terra decision, migration applied, preview and production URLs, open items (founder note, email provider). "Start here" → `prompts/phase-6-growth.md`, with the early-access products (Patchwire, Tandem, Nook, Terra) added to the Phase 6 backlog as separate build tracks, each starting from its PRD.
