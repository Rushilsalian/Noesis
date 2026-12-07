# Phase 6.2 Handoff — Scheduled Email & PDF Reports

- **Date:** 2026-12-05
- **Feature:** 6.2 — Scheduled Email & PDF Reports (`docs/specs/scheduled-reports.md`)
- **Status:** COMPLETE (migrations applied on `Rushil-dev`, RLS tests, unit tests, lint, typecheck, and static checks pass; email sending fails closed with `503 email_unconfigured` until `SMTP_HOST` is configured)
- **Latest migration applied:** `20261206000100_noesis_scheduled_reports.sql` (19/19)

## 1. What Was Built
- **Database (`20261206000100_noesis_scheduled_reports.sql`):** `noesis_report_schedules` and `noesis_report_deliveries` with RLS enabled (`noesis_is_member` viewer select, service-role mutations), due-index, and cross-workspace trigger (`noesis_report_schedule_check_workspace`).
- **Contracts (`packages/shared/src/scheduled-reports.ts`):** `CreateReportScheduleRequest`, `UpdateReportScheduleRequest`, `ReportSchedule`, `ReportDelivery`, `ReportScheduleListResponse`, and `email_unconfigured` error code.
- **PDF & Email Runner (`apps/web/lib/server/reports/`):**
  - `pdf-renderer.ts`: dependency-free PDF 1.4 multi-page binary generator (`renderDashboardReportPdf`).
  - `mailer.ts`: SMTP client via `nodemailer` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`), fail-closed when unset.
  - `service.ts`: cadence scheduler (`computeNextRunAt`), CRUD + `"Send now"` runner, and Vercel Cron batch runner executing queries strictly with `source: 'embed'` + `createEmbedScope(tenantValue)`.
- **Routes & Cron:** `/api/v1/dashboards/[id]/schedules`, `/api/v1/dashboards/[id]/schedules/[scheduleId]`, `/api/v1/dashboards/[id]/schedules/[scheduleId]/run`, and `/api/cron/reports` (`0 * * * *` in `apps/web/vercel.json`).
- **Console UI:** `apps/web/components/console/report-schedules-panel.tsx` accessible from the **Schedules** button in `dashboard-builder.tsx`.

## 2. Verification Summary
- `pnpm vitest run apps/web/lib/server/reports/reports.test.ts`: `3/3` passed.
- `pnpm -F @noesis/rls-tests exec vitest run src/reports.test.ts`: `2/2` passed on `Rushil-dev`.
- `pnpm lint`, `pnpm typecheck`, `pnpm check:no-hex`, `pnpm check:string-sql`, `pnpm check:migrations` (`19` files, `0` errors): all passed.

## 3. Start Here (Next Feature)
- **Feature 6.3:** Add BigQuery, Snowflake, and ClickHouse read-only connectors in `@noesis/shared`, `@noesis/query-engine`, Postgres `noesis_datasource_type` migration, and `apps/web` console forms.

