# Phase 5 handoff — Hardening, Billing, & Launch

- **Date:** 2026-12-05
- **Status:** PARTIAL (all local builds, lint, typecheck, unit/script tests, E2E, `pnpm audit`, and `Rushil-dev` RLS gates pass; live Razorpay/Sentry keys deferred to Vercel env config, and `p95 < 1.5s` embed load test target needs re-run against Vercel deployment co-located with Supabase)
- **Branch / base commit:** `main` (uncommitted Phase 4 open-source Atlas switch + Phase 5 changes on top of `e118c14`)
- **Supabase project:** `Rushil-dev` (`whegskwiqjcllpwkfiro`, `ap-southeast-2`; separate production project deferred by user)
- **Latest migration applied:** `20261205000100_noesis_launch_billing.sql` (18/18 migrations applied cleanly)

## 1. Exit gate results
| Criterion (`prompts/phase-5-launch.md` / `docs/specs/launch.md`) | Result | Evidence |
| --- | --- | --- |
| Razorpay INR checkout, cancel & HMAC webhook idempotency | PASS (unit + RLS) | Mocked unit tests (`razorpay.test.ts` 4/4, `service.test.ts` 6/6) + live DB idempotency tests in `tests/rls/src/billing.test.ts` (`4/4`); checkout returns `503 billing_unconfigured` until live `RAZORPAY_*` keys are configured |
| Plan limits (dashboards, MAV, Atlas) & branding badge | PASS | `limits.test.ts` (3/3) + `packages/embed-sdk` (`controller.test.tsx` 14/14, bundle budget `check-embed-size: ok`); `check:migrations` 18 files, 0 errors |
| Dedicated DB + full RLS tests | PASS | `pnpm test:rls`: 7 files passed, `232 passed | 1 skipped` (`pause_clear_forbidden` deliberate skip in `atlas-ingest.test.ts`); `Rushil-dev` used as active backend |
| Observability (`@sentry/nextjs` + `pino`) & Billing/Usage console UI | PASS | `@sentry/nextjs ^11.23.0` + `pino ^10.4.0` installed cleanly, `sentry-scrub.test.ts` passed, `/app/[slug]/settings/billing` built with `@noesis/charts` |
| Security review, CSP headers, audit, key-rotation runbook | PASS | Security headers tested in `apps/web/next-config.test.ts` (2/2) + configured on `web`, `atlas`, `main-site`; `docs/runbooks/key-rotation.md`; `pnpm audit --audit-level=high` -> `No known vulnerabilities found`; `check:no-hex` (0), `check:string-sql` (ok) |
| Docs (`/docs/*`) & Legal pages (`/legal/*`) + INR pricing sync | PASS | `/docs/lineage`, `/docs/atlas`, `/docs/embed/plans`; `/legal/{terms,privacy,acceptable-use,atlas-data}` with DPDP Act 2023 notice; `pnpm -F main-site test:e2e` -> `36/36` passed |
| 50-concurrent-viewer load test (`0%` 5xx, `p95 < 1.5s`) | PARTIAL (0% 5xx; WAN latency > 1.5s) | `node scripts/load-test-embed.mjs --seed-local` against local `next start` -> `250/250 HTTP 200`, `0` 5xx, `p50: 1181.75 ms`, `p95: 3401.24 ms`, `p99: 3450.58 ms` over WAN to Sydney `Rushil-dev`; re-run against deployed Vercel co-located with Supabase |

## 2. New dependencies added
- `apps/web/package.json`: `@sentry/nextjs` (`^11.23.0`), `pino` (`^10.4.0`)
- `apps/atlas/package.json`: `@sentry/nextjs` (`^11.23.0`), `pino` (`^10.4.0`)

## 3. What was built / changed
- **Billing contracts (`packages/shared`):** `src/billing.ts` (`PLAN_DEFINITIONS` for `free`, `starter` ₹2,999, `growth` ₹9,999, `atlas` ₹4,999, `all` ₹12,999), `src/errors.ts` (`plan_limit_exceeded`, `billing_unconfigured`, `invalid_signature`), `src/embed-public.ts` (`showBranding`), `src/sentry-scrub.ts`.
- **Database (`supabase/migrations/20261205000100_noesis_launch_billing.sql`):** `noesis_workspaces_plan_check`, `noesis_subscriptions` (RLS member read, service write), `noesis_billing_events` (RLS server-only), `noesis_usage_events` MAV partial index, `noesis_usage_month_summary`, `noesis_has_month_viewer`, `noesis_apply_razorpay_event`.
- **Billing API & webhooks (`apps/web`):** `lib/server/billing/{razorpay,service,limits}.ts`, `app/api/v1/billing/{route,checkout/route,cancel/route,usage/route}.ts`, `app/api/webhooks/razorpay/route.ts` (256 KB body limit + constant-time HMAC-SHA256 verification).
- **Enforcement & SDK branding:** `apps/web/lib/server/embed/dashboards.ts` (`createDashboard` dashboard cap), `apps/web/lib/server/embed-public/mint.ts` (HMAC `viewerHash` + MAV cap + `embed.viewer_seen`), `apps/web/lib/server/embed-public/dashboard.ts` (`showBranding` in parallel with prefetch), `packages/embed-sdk/src/core/{DashboardView.tsx,styles.ts,codes.ts}` (`Powered by Noesis` badge).
- **Observability & Console UI:** `apps/web/lib/server/logger.ts`, `apps/web/lib/server/http.ts` (`pino` structured redacted JSON via `logEvent`), `apps/atlas/lib/server/logger.ts`, Sentry `instrumentation*.ts` + `sentry.*.config.ts` in `web` & `atlas`, `apps/web/components/console/{billing-settings.tsx,nav-items.ts,workspace-nav.tsx}`, `apps/web/app/app/[slug]/settings/billing/page.tsx`.
- **Security, Docs & Legal:** Security headers in `apps/{web,atlas,main-site}/next.config.ts`, `docs/runbooks/key-rotation.md`, `.env.example`, `apps/web/app/docs/{lineage,atlas,embed/plans}/page.tsx`, `apps/main-site/app/legal/{terms,privacy,acceptable-use,atlas-data}/page.tsx`, `apps/main-site/components/{legal-doc,plans,site-footer}.tsx`, `apps/main-site/content/marketing.ts`.
- **Load test:** `scripts/load-test-embed.mjs`.

## 4. Open / Post-Handoff Launch Checklist
1. Add live Razorpay environment variables (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_PLAN_*_ID`) to `noesis-web` in Vercel Dashboard and register `https://<web-host>/api/webhooks/razorpay` in Razorpay.
2. Add optional `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` to `noesis-web` and `noesis-atlas` in Vercel Dashboard.
3. Have legal counsel finalize registered entity details in `/legal/terms`, `/legal/privacy`, `/legal/acceptable-use`, `/legal/atlas-data`, and set `NEXT_PUBLIC_CONTACT_EMAIL` before public announcement.
4. Deploy updated builds to Vercel (`noesis-site`, `noesis-web`, `noesis-atlas`), re-run `node scripts/load-test-embed.mjs --base-url https://<web-host> --dashboard-id ... --token ...` against co-located infrastructure to verify `p95 < 1.5s`, and cut over custom domains + provision a dedicated Supabase production project when scaling beyond launch.

