# Phase 5.1 handoff — Noesis brand restructure and studio website

- **Date:** 2026-12-07
- **Status:** PARTIAL (all local builds, lint, typecheck, unit/extensibility/compliance tests, 111 Playwright E2E tests, visual QA at 375/768/1440 light & dark, LCP/CLS checks, URL inventory check, and `Rushil-dev` migration + RLS tests pass; Vercel preview deploy with Supabase env vars, preview verification, user preview approval, and production deploy remain)
- **Branch / last commit:** `feat/brand-website` (uncommitted working tree on top of `main` @ `5906b11`)
- **Vercel:** preview pending (`noesis-site` needs Supabase & IP-secret env vars before `/api/waitlist` works on preview) · production unchanged (`https://noesis-site.vercel.app`, `dpl_4GqQpbN2719RMhbGknLxvDMcEfDa`)
- **Latest migration applied:** `20261207000100_noesis_waitlist.sql` (applied to dev project `Rushil-dev` / `whegskwiqjcllpwkfiro`)

## 1. Summary
Noesis has been restructured from a single data-visualisation framing into the **`<Product> by Noesis`** multi-product studio brand (*"Clarity, built."*) across four families (**Data**, **Geo**, **Developer & AI**, **Cloud**). `apps/main-site` now renders all 7 products and 4 families from validated MDX files in `apps/main-site/content/`, with a new shared brand system in `@noesis/ui`, 301 redirects preserving all pre-existing URLs, a server-only `noesis_waitlist` table + `POST /api/waitlist` endpoint + owner-gated waitlist admin view in `apps/web`, and consistent `<Product> by Noesis` lockups across `apps/web`, `apps/atlas`, `packages/lineage-viewer`, `tools/lineage-cli`, `examples/nextjs-host`, `Overview.md`, `CLAUDE.md`, and `TechnicalArchitecture.md`.

## 2. Exit gate results
| Criterion (`prompts/phase-5.1-brand-and-website.md`) | Result | Evidence |
|---|---|---|
| Spec approved by user (Atlas/Terra decision + statuses) | PASS | User approved `docs/specs/brand-website.md` on 2026-12-07 |
| All 7 products generated from registry; no hard-coded lists | PASS | `apps/main-site/lib/registry.test.ts` (4/4, incl. dummy `.mdx` extensibility test); `apps/main-site/next build` static-generated all 7 `/products/[slug]` + 4 `/families/[slug]` routes |
| No old brand names outside changelog | PASS | `git grep -n -i -E "Noesis Lineage|Noesis Embed|Noesis Atlas"` clean across `apps/`, `packages/`, `tools/`, `examples/`, `Overview.md`, `CLAUDE.md`, `TechnicalArchitecture.md` |
| No "Do not publish" content on public pages | PASS | `apps/main-site/content/content-compliance.test.ts` (7/7) |
| Waitlist works end-to-end on Vercel preview; migration prefix + RLS tests | PARTIAL (local + dev DB PASS; preview pending) | `node scripts/check-migration-prefix.mjs supabase/migrations/20261207000100_noesis_waitlist.sql` (0 errors, 0 warnings); `tests/rls/src/waitlist.test.ts` (2/2 on `Rushil-dev`); `apps/main-site/lib/waitlist.test.ts` (6/6); Playwright home→Terra→waitlist E2E passed; Vercel preview pending env vars |
| Perf targets (LCP < 2.5 s, CLS < 0.1) & visual QA clean | PASS (local) | Local `next start` at 1440px: `/` LCP 304 ms / CLS 0, `/products` 132 ms / 0, `/products/terra` 96 ms / 0, `/products/embed` 116 ms / 0, `/families/geo` 112 ms / 0, `/about` 84 ms / 0, `/open-source` 80 ms / 0, `/changelog` 84 ms / 0; Playwright 111/111 green across 375/768/1440px light & dark |
| All tests green | PASS | `pnpm test`: 130 files passed / 4 skipped, 2,248 tests passed / 20 skipped; `pnpm test:e2e:site`: 111/111; `tools/lineage-cli`: 225 pytest passed, `ruff` & `mypy --strict` clean; `pnpm lint` & `pnpm typecheck` green |
| Code & security review | PASS (self-audit) | Waitlist uses strict Zod, honeypot, HMAC-hashed IP rate limiting via `noesis_rate_limit_hit`, `noesis_waitlist` RLS with zero client policies, `@noesis/db/service` restricted to `lib/server/**` via ESLint, admin view checks `role = 'owner'` + email allowlist; `check-no-hex` 0, `check-no-string-sql` ok |
| Every URL in `url-inventory-before.md` returns 200 or 301 → 200 | PASS (local); preview/prod pending | `node scripts/verify-url-inventory.mjs --base-url http://localhost:3002`: 11/11 PASS (`/lineage`, `/embed`, `/atlas`, `/gitql` return 301 → 200) |
| Sign-in, checkout, existing subscriptions verified on preview & prod | NOT RUN | Pending Vercel preview & production deploy |
| Preview approved by user before prod deploy | NOT RUN | Pending preview deploy |
| Changelog entry & announcement draft ready | PASS | `apps/main-site/content/changelog/2026-12-07-product-studio.mdx` & `docs/brand/announcement-draft.md` |

## 3. Decisions made
- **Atlas / Terra split (`brand-architecture.md` §5):** Kept both separate — **Atlas by Noesis** (`live`, shows *"Data by Terra"*) as the user-facing market map app, and **Terra by Noesis** (`early-access`, shows *"Powers Atlas"*) as the underlying versioned geospatial data & scoring platform.
- **Product statuses:**
  - `live`: **Lineage**, **Embed**, **Atlas** (none marked beta in Phase 5 handoff)
  - `early-access`: **Terra**, **Patchwire**, **Tandem**, **Nook**
- **Legacy `/gitql` route:** Added 301 redirect `/gitql` → `/products` in `apps/main-site/next.config.ts` so all 7 registry products match `docs/products/*.md` without breaking existing indexed links.
- **Billing copy:** Kept all Razorpay plan IDs, slugs, prices, limits, `"Noesis Suite"`, and `"Powered by Noesis"` (master studio brand, zero `packages/embed-sdk` version bump). Updated only `PLAN_DEFINITIONS.all.tagline` in `packages/shared/src/billing.ts`.
- **Waitlist admin authorization:** Restricted `apps/web/app/app/waitlist/page.tsx` via `isStudioWaitlistAdmin` (requires both workspace `owner` membership in `noesis_workspace_members` AND email match against `NOESIS_STUDIO_ADMIN_EMAILS`, defaulting to `BILLING_ADMIN_EMAIL` / `DEFAULT_ADMIN_EMAIL`).

## 4. Final sitemap (`apps/main-site/app/sitemap.ts`)
21 routes generated dynamically from `getAllMarketingPaths()`:
- Static studio pages: `/`, `/products`, `/about`, `/open-source`, `/changelog`, `/contact`
- Legal pages: `/legal/terms`, `/legal/privacy`, `/legal/acceptable-use`, `/legal/atlas-data`
- Families (`content/families/*.mdx`): `/families/data`, `/families/geo`, `/families/developer-ai`, `/families/cloud`
- Products (`content/products/*.mdx`): `/products/lineage`, `/products/embed`, `/products/atlas`, `/products/terra`, `/products/patchwire`, `/products/tandem`, `/products/nook`
- Permanent `301` redirects in `apps/main-site/next.config.ts`: `/lineage` → `/products/lineage`, `/embed` → `/products/embed`, `/atlas` → `/products/atlas`, `/gitql` → `/products`

## 5. Product registry schema & how to add a product
**Schemas (`packages/shared/src/brand.ts`):**
- `FamilyFrontmatterSchema`: `slug, name, promise, order`
- `ProductFrontmatterSchema`: `slug, name, family, status ('live' | 'beta' | 'early-access' | 'exploring'), oneLiner, headline, problem, steps[3], features[], audience, trustPoints[], cta ({ label, href, external? } | { label, waitlist: true }), secondaryCta?, appUrl?, githubUrl?, openSource?, related[], relationshipNote?, order, accentFrom, faq?`
- `ChangelogFrontmatterSchema`: `slug, title, date, summary, products[]`
- `validateBrandRegistry()` enforces unique slugs, valid family references, `accentFrom === family`, and valid `related` slugs at build/test time.

**How to add a new product (no code changes needed):**
1. Create `apps/main-site/content/products/<slug>.mdx` with valid frontmatter matching `ProductFrontmatterSchema` (referencing an existing family slug in `family` and `accentFrom`, e.g. `data`, `geo`, `developer-ai`, or `cloud`).
2. Add any optional Markdown body notes below the frontmatter.
3. Run `pnpm test apps/main-site && pnpm -F main-site build`.
4. The new product automatically appears in the header **Products** mega-menu, footer family list, home page family grid, `/products` filterable catalog, `/families/<family>`, `/products/<slug>`, `/products/<slug>/opengraph-image`, and `/sitemap.xml` (using the shared `<ProductLockup />`, `<StatusBadge />`, and geometric icon fallback if a custom SVG is not yet added in `packages/ui/src/brand/product-icon.tsx`).

## 6. Database changes & deviations
| Object (`noesis_…`) | Type | RLS / policies |
|---|---|---|
| `public.noesis_waitlist` | Table (`id`, `product_slug`, `email`, `name`, `company`, `role`, `source`, `consent`, `created_at`, unique `(product_slug, email)`) | RLS enabled; zero client policies; `anon` and `authenticated` revoked; `service_role` only |
| `noesis_waitlist_product_created_idx` | Index on `(product_slug, created_at desc)` | n/a |

**Migration note:** `supabase db push` on `Rushil-dev` returned `DbPushMissingLocalError` because a co-tenant app on the shared `Rushil-dev` database applied remote migrations `20261207000001..06` (`noesis_patchwire_*`) not present in this repo's `supabase/migrations/`. Rather than modifying another project's migration history, `supabase/migrations/20261207000100_noesis_waitlist.sql` was applied to `Rushil-dev` via `pnpm supabase db query --remote --file supabase/migrations/20261207000100_noesis_waitlist.sql --yes` and `packages/db/src/types.ts` was regenerated with `pnpm db:types`. Note also `node scripts/check-migration-prefix.mjs` has 3 pre-existing errors on `20261206000700_noesis_reports_cron.sql` (`pg_cron`/`pg_net`), while `20261207000100_noesis_waitlist.sql` passes with `0` errors and `0` warnings.

## 7. New dependency added
- `apps/main-site/package.json`: `gray-matter@4.0.3` (YAML frontmatter parsing for `content/{families,products,changelog}/*.mdx`), `@noesis/shared`, `@noesis/db`.

## 8. Environment variables & open items
- **`noesis-site` (Vercel Preview & Production — NOT yet set):**
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  - `SUPABASE_SECRET_KEY`
  - `NOESIS_RATE_LIMIT_IP_SECRET` (>= 32 random chars)
  - Optional: `NEXT_PUBLIC_WEB_APP_URL`, `NEXT_PUBLIC_ATLAS_APP_URL`, `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_FORM_URL`, `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM`
- **`noesis-web` (optional):** `NOESIS_STUDIO_ADMIN_EMAILS` (comma-separated emails allowed to view `/app/waitlist`; defaults to `BILLING_ADMIN_EMAIL` / `DEFAULT_ADMIN_EMAIL`).
- **Open items for user:**
  1. Provide final founder note text for `/about` (currently a marked placeholder in `apps/main-site/app/about/page.tsx`).
  2. Decide whether to configure SMTP (`SMTP_HOST`, etc.) on `noesis-site` if waitlist confirmation emails are desired (currently skipped; UI confirms signup inline).
  3. Review `docs/brand/announcement-draft.md` and `apps/main-site/content/changelog/2026-12-07-product-studio.mdx`.

## 9. How to run
```bash
pnpm install
node scripts/check-no-hex.mjs && node scripts/gen-ui-tokens.mjs --check && node scripts/sync-lineage-viewer.mjs --check
node scripts/check-migration-prefix.mjs supabase/migrations/20261207000100_noesis_waitlist.sql
pnpm lint && pnpm typecheck && pnpm test
pnpm -F main-site build && pnpm test:e2e:site
pnpm -F @noesis/rls-tests exec vitest run src/waitlist.test.ts
node scripts/verify-url-inventory.mjs --base-url https://<preview-or-prod-url>
```

## 10. Start here (next session)
1. Deploy `feat/brand-website` to Vercel preview (`noesis-site` with Supabase env vars set, plus `noesis-web` and `noesis-atlas`), run `node scripts/verify-url-inventory.mjs --base-url <preview-url>`, verify waitlist end-to-end and test-mode billing/sign-in, then deploy to production after user approval.
2. For Phase 6 product tracks, read `CLAUDE.md`, this file, then **`prompts/phase-6-growth.md`**.
3. The four early-access products (**Patchwire** `6.8`, **Tandem** `6.9`, **Nook** `6.10`, **Terra** `6.11`) are added to the Phase 6 backlog in `prompts/phase-6-growth.md` as separate build tracks, each starting from its PRD linked in `docs/products/<slug>.md`.

