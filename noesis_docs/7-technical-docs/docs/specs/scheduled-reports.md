# Spec: Scheduled Email & PDF Reports (Feature 6.2)

- **Phase:** 6 (Growth) — Feature 6.2 (`prompts/phase-6-growth.md`)
- **Status:** Approved (autonomous sequential execution authorized)
- **Product:** Noesis Embed (`apps/web`)

---

## 1. Objective
Allow workspace editors, admins, and owners to configure recurring scheduled report deliveries (`daily`, `weekly`, `monthly`) for any dashboard, pinned to a concrete tenant scope (`tenant_value`) and optional filter preset, generating a self-contained PDF summary attachment (`%PDF-1.4`) and emailing recipients over SMTP (nodemailer) on an hourly Supabase pg_cron schedule that calls `/api/cron/reports` (Vercel Hobby allows daily crons only).

---

## 2. Architecture & Security Guarantees
1. **Strict tenant scoping:** Every schedule specifies a concrete `tenantValue` string and executes each dashboard chart strictly via `@noesis/query-engine` `runQuery` with `source: 'embed'` and `createEmbedScope(tenantValue)` (reusing read-only DB connections, bound parameters, and query cache). Schedules never leak rows across tenants.
2. **Fail-closed email delivery:** Uses SMTP via nodemailer (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`; `lib/server/reports/mailer.ts`). If `SMTP_HOST` is unset, manual/cron sends fail closed (`503 email_unconfigured`), while CRUD, PDF rendering, cadence calculation, and mocked delivery run 100% deterministically.
3. **Pure Node.js PDF 1.4 renderer (`lib/server/reports/pdf-renderer.ts`):** Builds a standards-compliant PDF binary directly in Node.js (header, dashboard title, tenant label, KPI highlights, top tabular rows per chart using `en-IN` formatting, page footer).
4. **Database & RLS (`supabase/migrations/20261206000100_noesis_scheduled_reports.sql`):**
   - `noesis_report_schedules` & `noesis_report_deliveries` (prefixed `noesis_`, RLS enabled).
   - Cross-workspace trigger prevents attaching a schedule to another workspace's dashboard.
   - Members (`viewer`+) can read schedules/deliveries; mutations go through validated API routes (`editor`+ role, max 10 schedules per workspace).
   - `/api/cron/reports` authorized via `REPORTS_CRON_SECRET` or `CRON_SECRET` (`isCronAuthorized`), triggered hourly by pg_cron job `noesis_reports_hourly` → `public.noesis_trigger_reports_cron()` (pg_net GET; bearer and base URL read from Vault secrets `noesis_reports_cron_secret` / `noesis_web_url`, see `20261206000700_noesis_reports_cron.sql`).

