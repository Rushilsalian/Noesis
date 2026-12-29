# Spec: Phase 5 — Hardening, Billing, Docs & Public Launch

> Status: DRAFT — awaiting user approval · Author: architect · Date: 2026-12-04
> Inputs: `CLAUDE.md`, `TechnicalArchitecture.md` §9–§11, `prompts/phase-5-launch.md`, `docs/handoffs/phase-4-handoff.md`, `docs/handoffs/phase-4.5-handoff.md`, `docs/specs/{foundation,embed-core,embed-sdk,atlas}.md`.
> User decisions already recorded (2026-12-04): stay on `Rushil-dev` (`whegskwiqjcllpwkfiro`) for now (defer separate prod DB); build against Razorpay test-mode & Sentry env var placeholders; launch on `*.vercel.app` URLs without custom domains for now; architect proposes INR plans & limits below for approval.

---

## 1. Goal and non-goals

**Goal:** make Noesis Embed and Noesis Atlas launch-ready with INR subscription plans via Razorpay, usage limit enforcement from `noesis_usage_events`, Sentry + `pino` observability, a workspace usage dashboard built with Noesis's chart/embed engine, full security hardening + key-rotation runbook, expanded docs & DPDP-aligned legal pages, and a 50-concurrent-viewer embed load test.

**Non-goals:** separate production Supabase project (deferred by user); custom domains (deferred by user); GST invoicing / multi-currency USD billing (INR only in Phase 5); Atlas multi-city expansion beyond MMR; self-serve GitQL billing; automated WhatsApp/email billing alerts.

---

## 2. Proposed INR Plans & Limits (for user approval)

`noesis_workspaces.plan` continues to hold `'free' | 'atlas' | 'all'` (preserving `noesis_atlas_access`) plus `'starter' | 'growth'`.

| Plan slug | Monthly INR | Dashboards (max) | Monthly Active Viewers (MAV) | Atlas cities | Embed branding badge | Notes |
|---|---:|---:|---:|---:|---|---|
| `free` | ₹0 | 2 | 50 | 0 | Shown (`"Powered by Noesis"`) | Dev & evaluation; Lineage CLI/viewer remain free OSS |
| `starter` | ₹2,999 | 10 | 1,000 | 0 | Removed | Early SaaS embeds |
| `growth` | ₹9,999 | 50 | 10,000 | 0 | Removed | Scaling multi-tenant SaaS |
| `atlas` | ₹4,999 | 2 | 50 | 1 (`MMR`) | Shown | Atlas MMR subscription + Free Embed tier |
| `all` | ₹12,999 | 50 | 10,000 | 1 (`MMR`) | Removed | Embed Growth + Atlas MMR bundle |

- **MAV definition:** distinct `viewerHash` (`HMAC-SHA256(NOESIS_TENANT_HASH_SECRET, workspaceId + ':' + (userId ?? tenantValue))`) recorded in `noesis_usage_events` (`event_type = 'embed.viewer_seen'`, metadata `{ viewerHash, dashboardId }`) within the current UTC calendar month (`date_trunc('month', now() at time zone 'UTC')`). Never stores raw tenant values or user emails.
- **MAV enforcement:** checked on `POST /api/v1/embed-tokens` (`mintToken`). If `currentMonthMav >= limit` AND this `viewerHash` has not been seen this month, refuse with `403 plan_limit_exceeded`. Existing active viewers this month continue uninterrupted.
- **Dashboard limit:** checked on `POST /api/v1/dashboards` (`createDashboard`). If total `noesis_dashboards` for the workspace `>= maxDashboards`, refuse with `403 plan_limit_exceeded`.
- **Atlas city limit:** enforced in `noesis_atlas_access` (`plan in ('atlas', 'all')` → 1 city `MMR`; others → `403 atlas_plan_required`, 0 cities).

---

## 3. Contract changes (`packages/shared`)

New `packages/shared/src/billing.ts` (exported from `index.ts`) and error code additions in `errors.ts`:
- `PlanSlug = z.enum(['free', 'starter', 'growth', 'atlas', 'all'])`
- `PaidPlanSlug = z.enum(['starter', 'growth', 'atlas', 'all'])`
- `SubscriptionStatus = z.enum(['created', 'authenticated', 'active', 'pending', 'halted', 'cancelled', 'completed', 'expired'])`
- `BillingSummaryResponse`: `{ workspaceId, plan, limits: { maxDashboards, maxMav, atlasCities, hideBranding }, usage: { dashboards, mav, embedQueries, cacheHitRate }, subscription: { id, razorpaySubscriptionId, status, targetPlan, currentEnd } | null, billingConfigured: boolean }`
- `CheckoutRequest`: `z.strictObject({ workspaceId: Uuid, plan: PaidPlanSlug })` → `CheckoutResponse`: `{ subscriptionId, shortUrl, keyId, plan }`
- `CancelSubscriptionRequest`: `z.strictObject({ workspaceId: Uuid })`
- `UsageDashboardResponse`: `{ rangeDays: 30, kpis: { queries30d, cacheHitPct, p95LatencyMs, mavMonth }, dailyQueries: QueryResult, dailyMav: QueryResult }` (uses `QueryResult` directly for `@noesis/charts` / Embed rendering).
- `EmbedDashboard` (`packages/shared/src/embed-public.ts`): add optional `showBranding: z.boolean().optional()` (default `true` unless workspace plan removes branding).
- `ApiErrorCode` additions: `'plan_limit_exceeded'` (403), `'billing_unconfigured'` (503), `'invalid_signature'` (401).

**Route handlers (new in `apps/web`):**
| Method & Path | Auth | Purpose |
|---|---|---|
| `GET /api/v1/billing?workspaceId=` | Session (member) | Current plan, limits, usage counts, active subscription |
| `POST /api/v1/billing/checkout` | Session (owner/admin) | Create Razorpay subscription for `target_plan`, insert `noesis_subscriptions` |
| `POST /api/v1/billing/cancel` | Session (owner/admin) | Cancel active subscription at cycle end |
| `GET /api/v1/billing/usage?workspaceId=` | Session (member) | 30-day usage & query latency series (`QueryResult`) |
| `POST /api/webhooks/razorpay` | `x-razorpay-signature` HMAC | Verify signature, deduplicate via `noesis_billing_events`, apply plan update |

---

## 4. Database changes (`supabase/migrations/20261205000100_noesis_launch_billing.sql`)

All objects prefixed `noesis_`, RLS enabled, `service_role` only unless stated:
1. **`noesis_workspaces.plan` check constraint:** `check (plan in ('free', 'starter', 'growth', 'atlas', 'all'))`.
2. **`noesis_subscriptions`** (RLS on; SELECT policy `noesis_subscriptions_select` for workspace members via `noesis_is_member(workspace_id, 'viewer')`; no client INSERT/UPDATE/DELETE):
   - `id uuid pk`, `workspace_id uuid not null fk -> noesis_workspaces on delete cascade`, `provider text not null default 'razorpay'`, `razorpay_subscription_id text not null unique`, `razorpay_plan_id text not null`, `target_plan text not null`, `status text not null`, `current_start timestamptz`, `current_end timestamptz`, `cancelled_at timestamptz`, `created_by uuid fk -> auth.users on delete set null`, `created_at`, `updated_at`.
   - Index `noesis_subscriptions_ws_idx (workspace_id, created_at desc)`.
3. **`noesis_billing_events`** (RLS on, **no client policies**, `anon`/`authenticated` revoked):
   - `event_id text pk` (Razorpay `x-razorpay-event-id` or deterministic hash), `event_type text not null`, `subscription_id text`, `payload_hash text not null`, `processed_at timestamptz not null default now()`.
4. **Indexes on `noesis_usage_events`:**
   - `noesis_usage_events_ws_type_time_idx (workspace_id, event_type, occurred_at desc)`.
   - `noesis_usage_events_mav_idx (workspace_id, occurred_at, (metadata ->> 'viewerHash')) where event_type = 'embed.viewer_seen'`.
5. **SQL functions (`security invoker`, `set search_path = ''`, `service_role` execute only):**
   - `noesis_usage_month_summary(p_workspace_id uuid, p_month_start timestamptz)` → returns `(dashboards_count bigint, mav_count bigint, queries_count bigint, cache_hits bigint)`.
   - `noesis_apply_razorpay_event(p_event_id text, p_event_type text, p_payload_hash text, p_razorpay_sub_id text, p_status text, p_current_start timestamptz, p_current_end timestamptz, p_cancelled_at timestamptz)` → inserts into `noesis_billing_events` (`on conflict do nothing`; returns `duplicate = true` if already processed), updates `noesis_subscriptions`, updates `noesis_workspaces.plan` (`target_plan` on `active`/`authenticated`; `'free'` on `halted`/`cancelled`/`completed`/`expired` when cycle ended), and inserts `noesis_audit_log` (`workspace.plan_change`).

---

## 5. Sequence of calls

1. **Checkout (`POST /api/v1/billing/checkout`):** Browser → Zod validate → session `getUser()` → `requireRole(owner|admin)` → check env keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_PLAN_ID_<PLAN>`) → `POST https://api.razorpay.com/v1/subscriptions` (Basic auth, `notes: { workspace_id, target_plan }`) → insert `noesis_subscriptions` (`status = 'created'`) → return `{ subscriptionId, shortUrl, keyId }`.
2. **Webhook (`POST /api/webhooks/razorpay`):** Razorpay → read raw body text (cap 256 KB) → verify `x-razorpay-signature` (`HMAC-SHA256(RAZORPAY_WEBHOOK_SECRET, rawBody)`, `crypto.timingSafeEqual`) → parse Zod event payload → call `noesis_apply_razorpay_event(...)` → `200 { ok: true }` (idempotent on duplicates).
3. **Limit enforcement:**
   - `createDashboard`: count `noesis_dashboards` vs `planLimit(plan).maxDashboards` before insert.
   - `mintToken`: compute `viewerHash` using `NOESIS_TENANT_HASH_SECRET`; call `noesis_usage_month_summary`; check whether `viewerHash` already exists this month; if new and `mav >= maxMav` return `403 plan_limit_exceeded`; otherwise record `embed.viewer_seen` in `noesis_usage_events`.
4. **Usage dashboard:** `/app/[slug]/settings/billing` displays plan tier, Razorpay checkout/cancel buttons (owners/admins), and embeds the Usage Dashboard built with `@noesis/charts` + `<NoesisDashboard>` preview/self-embed surface.

---

## 6. Vercel, Observability, Security & Docs

- **Vercel:** All routes `runtime = 'nodejs'`, `dynamic = 'force-dynamic'`, `maxDuration = 10` (`checkout` 15 s). Launch on existing `*.vercel.app` projects (`noesis-site`, `noesis-web`, `noesis-atlas`).
- **Observability (5.5):** Add `@sentry/nextjs` (active when `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` is set; `beforeSend` strips cookies, authorization headers, tokens, emails, SQL) and `pino` structured JSON logger (`packages/shared/src/logger.ts` or `apps/web/lib/server/logger.ts`) with `requestId` + redaction paths. Both new dependencies will be noted in the PR description per `CLAUDE.md`.
- **Security hardening (5.6):**
  - Add baseline security headers (`Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`) across `apps/web`, `apps/atlas`, `apps/main-site` `next.config.ts` (keeping `/api/v1/embed/*` CORS/framing rules intact).
  - Run `pnpm audit` + secrets scan; write `docs/runbooks/key-rotation.md` covering rotation of `NOESIS_ENCRYPTION_KEY`, `NOESIS_EMBED_SIGNING_KEY`, `NOESIS_TENANT_HASH_SECRET`, `NOESIS_RATE_LIMIT_IP_SECRET`, `CRON_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and `SUPABASE_SECRET_KEY`.
- **Docs & Legal (5.7):**
  - `apps/web/app/docs/`: add `/docs/lineage`, `/docs/atlas`, `/docs/embed/plans` (updating `DocsNav` and `apps/web` docs layout).
  - `apps/main-site/app/legal/`: add `/legal/terms`, `/legal/privacy` (DPDP Act 2023 aligned: Data Fiduciary notice, purpose limitation, withdrawal/erasure rights, grievance officer contact placeholder, sub-processors), `/legal/acceptable-use`, `/legal/atlas-data` (OSM ODbL + `data.gov.in` GODL), linked from `SiteFooter` and `sitemap.ts` (all marked *"Draft — review with legal counsel before commercial launch"*).
  - Update `apps/main-site/content/marketing.ts` & `plans.tsx` with the approved INR pricing tiers (`Free`, `Starter`, `Growth`, `Atlas`, `Suite`) and sync Atlas open-source copy.
- **Edge cases & failure modes:**
  - Webhook out-of-order delivery (`subscription.charged` before `subscription.activated`) → RPC checks status precedence & timestamps so stale events never downgrade an active cycle.
  - Missing Razorpay/Sentry env vars → app builds and runs cleanly; checkout returns `503 billing_unconfigured` with a clear UI message; Sentry is a no-op when DSN is unset.
  - `NOESIS_TENANT_HASH_SECRET` missing in dev → falls back only in non-production test/dev environments, never logs raw tenant values, fails closed in production.

---

## 7. Test plan

- **Unit (Vitest):** plan limits mapping, Razorpay webhook HMAC verification (valid, wrong sig, tampered body, oversized payload), idempotency, MAV enforcement (`new` vs `returning` viewer at cap), dashboard cap enforcement, `showBranding` flag in `embed-sdk`, Sentry scrubber, logger redaction, `main-site` legal/pricing copy tests.
- **RLS / DB (`tests/rls/src/billing.test.ts`):** `noesis_subscriptions` readable by workspace members, non-members see 0 rows, clients cannot insert/update/delete `noesis_subscriptions` or read/write `noesis_billing_events`, `noesis_apply_razorpay_event` and `noesis_usage_month_summary` are `service_role`-only, production-like seeded workspace/usage assertions on `Rushil-dev`.
- **E2E (Playwright):** billing settings page, plan limit error states, docs & legal routes reachable with 0 console/axe errors.
- **Load test (5.8):** `scripts/load-test-embed.mjs` driving **50 concurrent embed viewers** across cached dashboards (`/api/v1/embed/dashboards/:id` + `/api/v1/embed/query`), asserting 0% 5xx, p95 < 1,500 ms (cache hit budget).

---

## 8. File ownership (disjoint workstreams after spec approval)

| Task | Owner | Files |
|---|---|---|
| 5.4 DB migration + RLS | `db-engineer` | `supabase/migrations/20261205000100_noesis_launch_billing.sql`, `packages/db/src/types.ts`, `tests/rls/src/billing.test.ts` |
| Contracts | `architect` / `fullstack` | `packages/shared/src/{billing,errors,embed-public,index}.ts` |
| 5.2 + 5.3 Billing & limits | `fullstack` | `apps/web/lib/server/billing/**`, `apps/web/app/api/v1/billing/**`, `apps/web/app/api/webhooks/razorpay/**`, `apps/web/lib/server/embed/dashboards.ts`, `apps/web/lib/server/embed-public/{mint,dashboard}.ts`, `.env.example`, `scripts/verify-env.mjs` |
| 5.5 Observability + Usage UI | `fullstack` + `frontend` | `apps/web/sentry.*.ts`, `apps/atlas/sentry.*.ts`, `packages/shared/src/logger.ts`, `apps/web/app/app/[slug]/settings/{billing,usage}/**`, `apps/web/components/console/{billing,usage,workspace-nav,nav-items}*`, `packages/embed-sdk/src/**` (branding badge) |
| 5.6 Security & runbook | `security-reviewer` | `apps/{web,atlas,main-site}/next.config.ts`, `docs/runbooks/key-rotation.md`, audit report |
| 5.7 Docs & legal | `architect` + `frontend` | `apps/web/app/docs/**`, `apps/web/components/docs/**`, `apps/main-site/app/legal/**`, `apps/main-site/components/site-footer.tsx`, `apps/main-site/content/marketing.ts`, `apps/main-site/components/plans.tsx` |
| 5.8 Load test | `qa-engineer` | `scripts/load-test-embed.mjs` + report in `docs/handoffs/phase-5-handoff.md` |

