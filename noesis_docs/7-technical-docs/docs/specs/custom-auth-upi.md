# Spec: Custom Email Auth & Manual UPI Payments (Phase 5.2)

> Status: DRAFT — awaiting user approval and Step 0 env/domain inputs
> Date: 2026-12-07
> Base commit: `main` @ `6267959` (includes Phase 5.1 brand restructure & studio website)
> Inputs: `CLAUDE.md`, `TechnicalArchitecture.md` (§7, §9), `docs/handoffs/INDEX.md`, `docs/handoffs/phase-5-handoff.md`, `docs/handoffs/phase-5.1-handoff.md`, `docs/specs/brand-website.md`, `apps/main-site/content/products/*.mdx`

---

## 0. Blocking Prerequisites & Decisions Requiring Approval

### 0.1 Shared Parent Domain Blocker (`NOESIS_COOKIE_DOMAIN`)
Currently, the three Noesis Next.js apps run on subdomains of the custom domain `usenoesis.dev`:
- `apps/main-site` (`noesis-site`): `https://usenoesis.dev`
- `apps/web` (`noesis-web`): `https://app.usenoesis.dev`
- `apps/atlas` (`noesis-atlas`): `https://atlas.usenoesis.dev`

Because `.vercel.app` is on the Public Suffix List (PSL), browsers reject cookies with `Domain=.vercel.app`. A single shared sign-in session cookie across `main-site`, `web`, and `atlas` requires all apps to be served as subdomains of **one custom parent domain** (for example: `noesis.<tld>`, `app.noesis.<tld>`, `atlas.noesis.<tld>` with `NOESIS_COOKIE_DOMAIN=.noesis.<tld>`).

### 0.2 Step 0 Environment Variables (User-Provided, Runtime-Only)
All required vars must be configured in Vercel Preview + Production and `.env.local` (fail closed at runtime with a clear error naming the missing variable):
- `NOESIS_SMTP_HOST`, `NOESIS_SMTP_PORT`, `NOESIS_SMTP_USER`, `NOESIS_SMTP_PASS`, `NOESIS_SMTP_FROM`
- `NOESIS_ADMIN_EMAIL` (replaces hardcoded personal email in repo and `BILLING_ADMIN_EMAIL` / `NOESIS_STUDIO_ADMIN_EMAILS` defaults)
- `NOESIS_UPI_VPA`, `NOESIS_UPI_PAYEE_NAME`
- `NOESIS_AUTH_PEPPER` (32+ random bytes)
- `NOESIS_ACTION_SIGNING_KEY` (32+ random bytes)
- `NOESIS_COOKIE_DOMAIN` (shared parent domain, e.g. `.noesis.<tld>`)

### 0.3 Product/Migration Decisions to Confirm
1. **Existing Razorpay subscribers:** Default plan is to keep any active Razorpay subscriber's access until `current_period_end` (`source = 'razorpay_legacy'`), then renew via UPI, while the user cancels renewals in the Razorpay dashboard. (On `Rushil-dev`, DB count is **0** Razorpay subscribers; confirm whether a separate production DB or Razorpay live subscribers exist.)
2. **Google OAuth users → Email codes:** Confirm existing users who previously signed in with Google (if any) can move to 6-digit email codes / one-click email links (same email = same `noesis_users` UUID and workspaces).
3. **Phase 5.1 baseline:** Phase 5.1 is committed on `main` (`6267959`) with all local gates green (`PARTIAL` only because Vercel preview/prod deploys were pending). Confirm proceeding with Phase 5.2 on a new branch off `main` (`6267959`).

---

## 1. Current-State Audit

### 1.1 Supabase Auth Inventory
| Surface | Current Usage | Files / Objects |
|---|---|---|
| Browser Supabase client (`createBrowserClient`) | `createBrowserSupabase().auth.signInWithOtp` / `verifyOtp` | `packages/db/src/browser.ts`, `apps/web/components/sign-in-form.tsx`, `apps/atlas/components/sign-in-form.tsx` |
| SSR / Server session helpers (`@supabase/ssr`) | `createServerSupabase()`, `updateSession()`, `handleAuthCallback()`, `auth.getUser()`, `auth.signOut()` | `packages/db/src/server.ts`, `packages/db/src/proxy.ts`, `packages/db/src/auth.ts`, `apps/web/proxy.ts`, `apps/atlas/proxy.ts`, `apps/web/app/auth/{callback,sign-out}/route.ts`, `apps/atlas/app/auth/{callback,sign-out}/route.ts` |
| Server pages & data loaders using `supabase.auth.getUser()` or session RLS | App shell, workspace queries, builder data, waitlist admin, Atlas home/map | `apps/web/app/app/layout.tsx`, `apps/web/app/app/[slug]/dashboards/builder-data.ts`, `apps/web/app/app/waitlist/page.tsx`, `apps/web/lib/server/workspaces-query.ts`, `apps/web/lib/server/lineage/auth.ts`, `apps/web/app/api/v1/workspaces/route.ts`, `apps/atlas/app/page.tsx`, `apps/atlas/app/map/page.tsx`, `apps/atlas/lib/server/pipeline.ts` |
| Service-role `auth.admin` lookups | `service.auth.admin.getUserById()` for email lookup | `apps/web/lib/server/lineage/devices.ts`, `apps/web/lib/server/billing/manual-upi.ts` |
| OAuth / Google sign-in | Not exposed in UI (`sign-in-form.tsx` uses email OTP/magiclink); `supabase/config.jsonc` has default `[auth]` placeholders (`site_url = "http://127.0.0.1:3000"`) | `supabase/config.jsonc` |
| Lineage CLI `share` login | Device-code flow (`/api/v1/cli/device*`, `/api/v1/cli/tokens*`, `/cli/device`, `/cli/tokens`) backed by `noesis_cli_device_codes` & `noesis_cli_tokens`, tied to `auth.users` | `tools/lineage-cli/src/noesis_lineage/share/{auth,client,commands}.py`, `apps/web/lib/server/lineage/devices.ts`, `apps/web/app/api/v1/cli/**` |
| Foreign keys to `auth.users(id)` (13 FKs across 11 `noesis_*` tables) | `noesis_workspaces.created_by`, `noesis_workspace_members.user_id`, `noesis_api_keys.{created_by,revoked_by}`, `noesis_dashboards.created_by`, `noesis_lineage_reports.owner_id`, `noesis_cli_tokens.user_id`, `noesis_cli_device_codes.user_id`, `noesis_lineage_report_events.owner_id`, `noesis_embed_origins.created_by`, `noesis_subscriptions.created_by`, `noesis_report_schedules.created_by`, `noesis_manual_payments.submitted_by` | `supabase/migrations/20261201000000_noesis_core.sql` + subsequent migrations |
| DB policies & functions using `auth.uid()` | Policies: `noesis_atlas_alerts_{select,update}`, `noesis_atlas_watches_{select,insert,update,delete}`, `noesis_lineage_reports_owner_select`; Functions: `public.noesis_is_member`, `public.noesis_create_workspace` | `20261201000000`, `20261201000100`, `20261201000400`, `20261206000400` |
| Co-tenant objects in `Rushil-dev` (DO NOT TOUCH) | `progressify_*` FKs to `auth.users` | Shared Supabase DB — strictly untouched |
| Removed (2026-12-10) | `noesis_patchwire_*` tables/functions | Dropped by `20261210000100_noesis_drop_patchwire.sql`; Patchwire is a Noesis Lab design-stage project |
| Client-exposed anon/publishable key | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `packages/db/src/{env,browser,server,proxy}.ts` and `.env.example` | `packages/db/src/*`, `apps/{web,atlas,main-site}/.env.example` |

**Database counts on `Rushil-dev` (`whegskwiqjcllpwkfiro`):**
- Total rows in `auth.users`: **11** (includes co-tenant projects)
- Distinct `auth.users` referenced by any `noesis_*` table: **5**

### 1.2 Razorpay & Existing Manual UPI Touchpoints
| Area | Current Touchpoints |
|---|---|
| Razorpay server SDK / API | `apps/web/lib/server/billing/razorpay.ts` + `razorpay.test.ts`, `apps/web/lib/server/billing/service.ts` + `service.test.ts` |
| Checkout, Cancel & Webhook routes | `apps/web/app/api/v1/billing/checkout/route.ts`, `apps/web/app/api/v1/billing/cancel/route.ts`, `apps/web/app/api/webhooks/razorpay/route.ts` |
| Shared billing contracts & Sentry scrub | `packages/shared/src/billing.ts` (`razorpaySubscriptionId`, `CheckoutRequest`, `CheckoutResponse`, `SubscriptionStatus`), `packages/shared/src/sentry-scrub.ts` (`x-razorpay-signature`) |
| Env vars | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_PLAN_{STARTER,GROWTH,ATLAS,ALL}_ID` in `.env.example` & `apps/web/.env.example` |
| Database tables / functions | `noesis_subscriptions` (`provider`, `razorpay_subscription_id`, `razorpay_plan_id`), `noesis_billing_events`, `noesis_apply_razorpay_event` (`20261205000100_noesis_launch_billing.sql`), `noesis_manual_payments`, `noesis_review_manual_payment` (`20261206000600_noesis_manual_payments.sql`) |
| Existing manual UPI code (to upgrade) | `apps/web/lib/server/billing/manual-upi.ts` + `apps/web/app/api/v1/billing/manual/{route,qr/route,review/route}.ts` currently execute approval on `GET` without platform-admin session or `POST` confirmation, lack `noesis-payment-proofs` storage bucket retention, and hardcode a personal email (`DEFAULT_ADMIN_EMAIL`) |
| Hardcoded personal email in repo | `apps/web/lib/server/billing/manual-upi.ts`, `apps/web/lib/server/waitlist-admin.ts`, `.env.example`, `apps/web/.env.example`, and unit tests (`manual-upi.test.ts`, `waitlist-admin.test.ts`, `billing.test.ts`) |
| UI & Marketing / Docs / Legal | `apps/web/components/console/billing-settings.tsx`, `apps/web/app/docs/embed/plans/page.tsx`, `apps/main-site/components/plans.tsx`, `apps/main-site/app/legal/terms/page.tsx` |

### 1.3 Active Paying Razorpay Subscribers Count (`Rushil-dev`)
- `public.noesis_subscriptions`: **0 rows** (0 Razorpay, 0 manual UPI)
- `public.noesis_billing_events`: **0 rows**
- `public.noesis_manual_payments`: **0 rows**
- `public.noesis_workspaces` with `plan <> 'free'`: **1 row** (`slug = 'design-qa'`, `plan = 'atlas'`, `0` subscription rows — seeded by `apps/web/scripts/design-qa-account.mjs`), **4 rows** on `'free'`.

### 1.4 Phase 5.1 Surfaces Touching Sign-in or Billing
- **Marketing header & mobile menu (`apps/main-site/components/{site-header,mega-menu}.tsx`):** "Sign in" CTA currently points to `${WEB_APP_URL}/sign-in` (`apps/main-site/lib/site-config.ts`) with no return-to URL.
- **Pricing section (`apps/main-site/components/plans.tsx`, rendered on `/`):** Mentions Razorpay INR billing in features and footer note; CTAs all point to `webAppLinks.console` (`${WEB_APP_URL}/app`). Dedicated `/pricing` route does not exist yet (can be added or linked cleanly alongside `/#pricing`).
- **Product registry & CTAs (`apps/main-site/content/products/*.mdx`):**
  - Live products (`lineage`, `embed`, `atlas`) use `cta.href` pointing to `https://app.usenoesis.dev` / `https://atlas.usenoesis.dev` (must support custom parent domain overrides via `NEXT_PUBLIC_WEB_APP_URL` / `NEXT_PUBLIC_ATLAS_APP_URL` / `NEXT_PUBLIC_SITE_URL` + upgrade CTAs).
  - Early-access products (`terra`, `patchwire`, `tandem`, `nook`) use `cta: { label: 'Join the early-access waitlist', waitlist: true }` (unchanged).
- **Waitlist admin view (`apps/web/app/app/waitlist/page.tsx`, `apps/web/lib/server/waitlist-admin.ts`):** Uses `createServerSupabase().auth.getUser()` and hardcoded fallback `DEFAULT_ADMIN_EMAIL`. Must switch to `requirePlatformAdmin()` from `packages/auth`.
- **Cross-app lockups & account menus (`apps/web/app/app/[slug]/layout.tsx`, `apps/atlas/app/map/page.tsx`):** Currently show only a `Sign out` form (`POST /auth/sign-out`). Must show the signed-in user's name/email, `Sign out`, and `Sign out everywhere`.
- **URL inventory (`docs/brand/url-inventory-before.md` & `scripts/verify-url-inventory.mjs`):** All 11 pre-5.1 URLs + 301 redirects (`/lineage`, `/embed`, `/atlas`, `/gitql`) must continue passing.

---

## 2. Step 2 — Database Design & Migrations (Dev First)

### 2.1 Migration 1: `<ts>_noesis_custom_auth.sql`
1. **Tables (all `noesis_` prefixed, RLS enabled):**
   - `public.noesis_users`:
     - `id uuid primary key default gen_random_uuid()`
     - `email citext unique not null` (requires `citext` extension if not already enabled; check/enable in `extensions` or `public`)
     - `name text`
     - `is_platform_admin boolean not null default false`
     - `email_verified_at timestamptz`
     - `created_at timestamptz not null default now()`
     - `last_sign_in_at timestamptz`
     - `disabled_at timestamptz`
   - `public.noesis_auth_codes`:
     - `id uuid primary key default gen_random_uuid()`
     - `email citext not null`
     - `code_hash text not null` (HMAC-SHA256 using `NOESIS_AUTH_PEPPER`)
     - `link_token_hash text unique` (for one-click link in the same email; single-use)
     - `purpose text not null check (purpose in ('sign_in', 'verify_email'))`
     - `expires_at timestamptz not null`
     - `attempts integer not null default 0`
     - `consumed_at timestamptz`
     - `ip_hash text`
     - `created_at timestamptz not null default now()`
     - Index: `noesis_auth_codes_email_created_idx on (email, created_at desc)`
   - `public.noesis_sessions`:
     - `id uuid primary key default gen_random_uuid()`
     - `user_id uuid not null references public.noesis_users(id) on delete cascade`
     - `token_hash text unique not null`
     - `purpose text not null check (purpose in ('web', 'cli'))`
     - `scopes text[] not null default '{}'`
     - `name text`
     - `created_at timestamptz not null default now()`
     - `last_seen_at timestamptz not null default now()`
     - `expires_at timestamptz not null`
     - `ip_hash text`
     - `user_agent text`
     - `revoked_at timestamptz`
     - Index: `noesis_sessions_user_idx on (user_id, created_at desc)`
2. **User migration (read-only on `auth.users`, zero deletions):**
   - Insert into `public.noesis_users (id, email, name, email_verified_at, created_at, last_sign_in_at)` every `auth.users` row whose `id` is referenced by any Noesis table (`noesis_workspaces`, `noesis_workspace_members`, `noesis_api_keys`, `noesis_dashboards`, `noesis_lineage_reports`, `noesis_cli_tokens`, `noesis_cli_device_codes`, `noesis_lineage_report_events`, `noesis_embed_origins`, `noesis_subscriptions`, `noesis_report_schedules`, `noesis_manual_payments`, `noesis_atlas_watches`, `noesis_atlas_alerts`), **preserving the exact `uuid`**.
   - Re-point all 13 foreign keys on `noesis_*` tables from `auth.users(id)` to `public.noesis_users(id)` (plus add FKs for `noesis_atlas_watches.user_id` and `noesis_atlas_alerts.user_id` if absent).
   - One-off server script (`pnpm auth:bootstrap-admin` / `scripts/set-platform-admin.ts`): reads `NOESIS_ADMIN_EMAIL` at runtime and sets `is_platform_admin = true` for that user (never hardcoded in SQL).
3. **RLS without Supabase Auth (`noesis_app` role):**
   - Create `NOLOGIN`, `NOBYPASSRLS` role `noesis_app` (idempotent `do $$ ... $$`) with least-privilege `USAGE` on `public` and table grants (`SELECT`/`INSERT`/`UPDATE`/`DELETE` as needed per policy).
   - Replace `auth.uid()` in `public.noesis_is_member`, `public.noesis_create_workspace`, and all `noesis_*` RLS policies with `nullif(pg_catalog.current_setting('noesis.user_id', true), '')::uuid`.
   - Update all `noesis_*` RLS policies from `to authenticated` to `to noesis_app`.
   - Revoke all privileges on all `noesis_*` tables (and `public` schema objects owned by Noesis) from `anon` and `authenticated` (except if `noesis_lineage_reports` public share reads are moved server-side via `service_role` / `noesis_app` — all browser Supabase clients are removed, so `anon` and `authenticated` get zero grants on `noesis_*`).
   - Add a `public.noesis_with_user` / pooled transaction helper in `@noesis/db` that executes inside a Postgres transaction:
     `set local role noesis_app; select set_config('noesis.user_id', $1, true);`
   - Service-role access reserved strictly for auth internals (`noesis_auth_codes`, `noesis_sessions`, `noesis_users` lookup/upsert), cron, and explicit platform-admin actions.

### 2.2 Migration 2: `<ts>_noesis_manual_payments.sql`
*(Note: reconciles and upgrades the prior `20261206000600_noesis_manual_payments.sql` and `noesis_subscriptions`.)*
1. `public.noesis_payment_requests`:
   - `id uuid primary key default gen_random_uuid()`
   - `reference text unique not null` (short code, e.g. `NSS-7K3Q9P`)
   - `workspace_id uuid not null references public.noesis_workspaces(id) on delete cascade`
   - `user_id uuid not null references public.noesis_users(id) on delete cascade`
   - `product_slug text not null`
   - `plan text not null`
   - `period_months integer not null default 1 check (period_months >= 1 and period_months <= 12)`
   - `amount_inr numeric(12,2) not null check (amount_inr > 0)`
   - `status text not null default 'pending' check (status in ('pending','submitted','approved','rejected','expired','cancelled'))`
   - `utr text`
   - `proof_path text`
   - `submitted_at timestamptz`
   - `decided_at timestamptz`
   - `decided_by uuid references public.noesis_users(id) on delete set null`
   - `decision_reason text`
   - `expires_at timestamptz not null`
   - `created_at timestamptz not null default now()`
   - Unique partial index: `noesis_payment_requests_utr_unique_idx on (utr) where status in ('submitted', 'approved') and utr is not null`.
2. `public.noesis_subscriptions` (recreate / alter cleanly while preserving legacy Razorpay columns read-only or migrating existing rows):
   - Since `Rushil-dev` has 0 rows in `noesis_subscriptions`, alter/add the canonical columns: `product_slug`, `plan`, `status ('active'|'grace'|'expired'|'cancelled')`, `current_period_start`, `current_period_end`, `source ('upi_manual'|'razorpay_legacy')`, `last_payment_request_id`, `updated_at`, plus a partial unique index enforcing at most one active/grace row per `(workspace_id, product_slug)`. Keep historical Razorpay columns nullable/read-only (do not drop legacy tables such as `noesis_billing_events`).
   - Backfill any existing Razorpay-paid rows with `source = 'razorpay_legacy'` and their `current_period_end`.
3. `public.noesis_admin_actions`:
   - `id uuid primary key default gen_random_uuid()`
   - `payment_request_id uuid not null references public.noesis_payment_requests(id) on delete cascade`
   - `action text not null check (action in ('approve', 'reject'))`
   - `token_hash text unique not null`
   - `expires_at timestamptz not null`
   - `used_at timestamptz`
   - `created_at timestamptz not null default now()`
4. Private storage bucket `noesis-payment-proofs`:
   - `public = false`, `file_size_limit = 5242880` (5 MB), `allowed_mime_types = ['image/jpeg', 'image/png', 'application/pdf']`.
   - Zero `storage.objects` policies; server-only access via `service_role`.
5. RLS on `noesis_payment_requests`, `noesis_subscriptions`, `noesis_admin_actions`:
   - `noesis_app` can `SELECT` `noesis_payment_requests` and `noesis_subscriptions` where `public.noesis_is_member(workspace_id, 'viewer')`.
   - `noesis_admin_actions` has zero client/app policies (service-role only).
   - `anon` and `authenticated` revoked on all tables.

---

## 3. Step 3 — Auth & Mail Packages (`packages/auth`, `packages/mail`)

- **`packages/mail`:**
  - `nodemailer` wrapper reading `NOESIS_SMTP_HOST`, `NOESIS_SMTP_PORT`, `NOESIS_SMTP_USER`, `NOESIS_SMTP_PASS`, `NOESIS_SMTP_FROM` at runtime (fail with explicit error naming the missing var when invoked without config).
  - Plain branded templates (HTML + text): sign-in code (+ one-click link), payment received, payment approved receipt, payment rejected with reason, renewal reminder (7-day & 1-day), admin payment approval request.
  - Never log OTP codes, signing tokens, or full email addresses.
- **`packages/auth`:**
  - **Sign-in request (`POST /api/auth/request`):** accepts email + optional `next`, enforces per-email (60 s cooldown + hourly cap) and per-IP rate limits, generates 6-digit numeric code + random one-click link token, stores HMAC-SHA256 hashes (keyed with `NOESIS_AUTH_PEPPER`) with 10-minute expiry in `noesis_auth_codes`, sends email via `packages/mail`, returns identical `200 { ok: true }` response whether or not the email exists.
  - **Verification (`POST /api/auth/verify` and link confirmation):** verifies code (max 5 attempts, single-use) or one-click token (`POST`-confirmed or atomic consume on sign-in click), upserts `noesis_users`, updates `email_verified_at` & `last_sign_in_at`, rotates session (revokes prior session if present, issues new 32-byte random token, stores SHA-256/HMAC hash in `noesis_sessions` with `purpose = 'web'` and 30-day sliding expiry), sets `HttpOnly; Secure; SameSite=Lax; Domain=<NOESIS_COOKIE_DOMAIN>; Path=/` cookie.
  - **Session management:**
    - `getCurrentUser()`, `requireUser()`, `requireRole(workspaceId, minRole)`, `requirePlatformAdmin()`.
    - Sliding 30-day refresh in Next.js middleware/proxy (`apps/web`, `apps/atlas`, `apps/main-site` where needed).
    - Origin check (`Origin` / `Referer` vs host) on all state-changing routes.
    - `POST /api/auth/sign-out` (revokes current session + clears cookie) and `POST /api/auth/sign-out-everywhere` (revokes all `noesis_sessions` for `user_id` + clears cookie).
  - **Lineage CLI device flow:**
    - Reuse/upgrade `/api/v1/cli/device*` and `tools/lineage-cli`: CLI calls start → user confirms in browser on `/cli/device` using `packages/auth` session → CLI polls token endpoint and receives a scoped (`lineage:share`), revocable `noesis_sessions` (`purpose = 'cli'`) token (updating `authenticateCliToken` and `/cli/tokens` to read/revoke `noesis_sessions` where `purpose = 'cli'`).
  - **Remove Supabase Auth & Browser Client:**
    - Delete `packages/db/src/browser.ts`, `packages/db/src/auth.ts`, `packages/db/src/proxy.ts`, `@supabase/ssr` dependency, OAuth callbacks, and all `supabase.auth.*` calls.
    - Move any remaining client/SSR queries to server components, route handlers, and server actions using `@noesis/db` (`withUserRls(userId, fn)` running `set local role noesis_app` + `noesis.user_id`).

---

## 4. Step 4 & 4b — UPI Payments & Phase 5.1 Surfaces

### 4.1 Server-Side Plan Config & Access Checks
- Move product plan definitions (names, limits, INR prices, period months, test ₹1 plan flag if enabled) into a server-side config keyed by product `slug` from the 5.1 registry (`embed`, `atlas`, `suite`/bundle).
- Update `apps/main-site` pricing view (`/pricing` and home pricing section) to read from this config and start the "Pay with UPI" flow for live products (early-access products keep the waitlist CTA).
- Replace Razorpay plan checks (`noesis_workspaces.plan` / `noesis_atlas_access` / `limits.ts`) with `noesis_subscriptions` checks (`status in ('active', 'grace')`, synced/authoritative with workspace entitlements).

### 4.2 End-to-End UPI Payment Flow
1. **Create Request:** User picks a plan on `/pricing`, product CTA, or in-app billing dialog → server creates `noesis_payment_requests` (`pending`, 48 h expiry, unique `NSS-XXXXXX` reference, server-computed `amount_inr`).
2. **Pay Screen:** Server renders QR SVG (`upi://pay?pa=<VPA>&pn=<payee>&am=<amount>&cu=INR&tn=<reference>`), exact INR amount, reference code, and mobile `upi://` deep link.
3. **Submit Proof:** User enters 12-digit UTR (format validated, duplicate `submitted`/`approved` UTR rejected with 409) and uploads JPG/PNG/PDF ≤ 5 MB (magic-byte verified) → stored in private `noesis-payment-proofs` bucket, request transitions to `submitted`, confirmation email sent to customer ("Payment under review, usually within 24 hours").
4. **Admin Email (`NOESIS_ADMIN_EMAIL`):** Includes reference, workspace, customer email, product, plan, amount, UTR, submitted time, 7-day signed proof link (or attachment), and **Approve** / **Reject** links pointing to `/admin/payments/confirm?token=...` (backed by hashed single-use token in `noesis_admin_actions`, 7-day expiry).
5. **Confirmation Page (`GET` + `POST`):**
   - `GET /admin/payments/confirm?token=...` NEVER mutates state (protects against email link scanners). Requires `requirePlatformAdmin()` (redirects to email-code sign-in with `next` if unauthenticated). Displays request summary, proof preview, and a `POST` confirmation form (Reject requires a non-empty `decision_reason`).
   - `POST` atomically consumes the `noesis_admin_actions` token and updates `noesis_payment_requests`:
     - **Approve:** in one DB transaction, marks request `approved`, creates/extends `noesis_subscriptions` (`current_period_end = greatest(now(), existing_end) + interval '<period_months> months'`, `status = 'active'`, `source = 'upi_manual'`), updates workspace entitlements, sends customer receipt email.
     - **Reject:** marks request `rejected` with `decision_reason`, emails customer the reason and a retry link.
6. **Admin Fallback Page (`/admin/payments`):** Platform-admin-only page listing `submitted` (and recent) requests with inline proof preview and the same Approve / Reject `POST` actions.
7. **Vercel Cron (`/api/cron/billing-housekeeping`):**
   - Expire unpaid `pending` requests past 48 h (`expired`).
   - Send renewal reminders at 7 days and 1 day before `current_period_end`.
   - Transition `active` → `grace` on period end; after 3 days in `grace`, transition to `expired` (drop access to free limits, never delete customer data).
   - Purge `noesis-payment-proofs` files older than 180 days.
8. **Remove Razorpay:** Delete `razorpay.ts`, `/api/webhooks/razorpay`, `/api/v1/billing/checkout`, `/api/v1/billing/cancel`, `RAZORPAY_*` env vars, and Razorpay UI/copy. Keep legacy DB table `noesis_billing_events` / columns read-only (not dropped).

### 4.3 Phase 5.1 Surface Updates
- `apps/main-site` header & mobile nav "Sign in" → shared auth `/sign-in?next=<current_url>` on the parent domain.
- `apps/main-site` pricing section / `/pricing` → "Pay with UPI" flow, remove Razorpay wording, keep 5.1 Schematic design system and `<StatusBadge />`.
- `apps/web/app/app/waitlist/page.tsx` → protect with `requirePlatformAdmin()` from `packages/auth` (remove `DEFAULT_ADMIN_EMAIL` hardcoded fallback).
- Product app headers (`apps/web`, `apps/atlas`) → account menu showing user name/email, `Sign out`, and `Sign out everywhere`.
- Re-run `scripts/verify-url-inventory.mjs` against preview to confirm all 5.1 URLs & 301 redirects still pass.

---

## 5. Step 5 & 6 — Docs, Legal, & Verification Plan

- **Docs:** Update `CLAUDE.md`, `TechnicalArchitecture.md` (§5, §7, §9), and `Overview.md` trust section to reflect custom email-code auth, `noesis_app` RLS, server-only DB access, and UPI payments.
- **Legal pages (`apps/main-site/app/legal/{terms,privacy}/page.tsx`):**
  - Terms: manual UPI verification flow + clearly marked refund policy placeholder for user to finalize.
  - Privacy: proof files stored in private `noesis-payment-proofs` bucket for 180 days, then purged by cron.
- **Tests (`qa-engineer` + `security-reviewer`):**
  - Auth unit/integration tests: code expiry, single-use, 5-attempt lockout, 60 s resend cooldown, per-email/IP rate limits, no account enumeration, session rotation, cookie attributes (`HttpOnly`, `Secure`, `SameSite=Lax`, `Domain`), sign-out-everywhere, cross-app cookie sharing, CLI device flow.
  - RLS tests on `Rushil-dev`: `noesis_app` + `noesis.user_id` sees only own workspaces; unset `noesis.user_id` returns 0 rows; `anon`/`authenticated` have zero access.
  - Payment tests: server-enforced INR amount, duplicate UTR rejection, proof MIME/size/magic-byte validation, admin action token single-use/expiry/wrong-request/replay, `GET` non-mutation, non-admin 403/404, subscription extension across `active`/`grace`/`expired`.
  - Migration verification script on `Rushil-dev` (IDs only, zero PII): verify all 5 migrated `noesis_users` keep their UUIDs and workspace/lineage memberships.
- **Mandatory reviews:** `security-reviewer` PASS + `code-reviewer` APPROVE before cut-over.

---

## 6. Step 7 — Cut-over Sequence

1. **Dev & Preview:** Apply both migrations to `Rushil-dev`, run `pnpm auth:bootstrap-admin`, run full Vitest + RLS + Playwright + `verify-url-inventory.mjs` suites, deploy Vercel preview across all 3 apps with Step 0 env vars, and verify end-to-end with a ₹1 test plan approved from `NOESIS_ADMIN_EMAIL`.
2. **User Approval Gate:** Present preview results, review verdicts (`security-reviewer` PASS, `code-reviewer` APPROVE), and request explicit approval before touching production.
3. **Production:** Apply migrations, run `pnpm auth:bootstrap-admin`, deploy production, run smoke tests (admin sign-in, existing user sign-in, ₹1 payment approved by email), and draft user notice email (*"Sign-in now uses a code sent to your email."*) for approval.

