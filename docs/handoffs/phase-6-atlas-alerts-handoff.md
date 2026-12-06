# Phase 6.7 Mini-Handoff — Atlas Alerts for Watched Micro-Markets

**Date:** 2026-12-05  
**Status:** COMPLETE  
**Spec:** [atlas-alerts.md](../specs/atlas-alerts.md)

---

## 1. Summary of Implementation

### Database Schema & RLS (`supabase/migrations`)
- Applied [20261206000400_noesis_atlas_alerts.sql](../../supabase/migrations/20261206000400_noesis_atlas_alerts.sql) on `Rushil-dev` and regenerated [packages/db/src/types.ts](../../packages/db/src/types.ts):
  - `public.noesis_atlas_watches`: workspace/member-scoped watches per `(micromarket_id, city, metric)` with `min_delta` and optional `email_enabled`.
  - `public.noesis_atlas_alerts`: triggered alert events tracking `previous_value`, `current_value`, `delta`, `summary`, `email_status` (`sent | skipped | failed`), and `read_at`.
  - Strict RLS policies enforce member ownership on `noesis_atlas_watches` (`select/insert/update/delete`) and read/mark-read on `noesis_atlas_alerts` (`select/update`), while alert creation is restricted to `service_role`.

### Contracts, Server Evaluator & Routes (`@noesis/shared`, `apps/atlas`)
- Extended [packages/shared/src/atlas.ts](../../packages/shared/src/atlas.ts) with `AtlasWatchMetric`, `AtlasWatch`, `CreateAtlasWatchRequest`, `AtlasWatchesResponse`, `AtlasAlert`, `AtlasAlertsResponse`, and `MarkAtlasAlertReadRequest`.
- Extracted shared `authorizeAtlasCaller` helper inside [pipeline.ts](../../apps/atlas/lib/server/pipeline.ts) and created:
  - `/api/v1/atlas/watches` ([watches/route.ts](../../apps/atlas/app/api/v1/atlas/watches/route.ts))
  - `/api/v1/atlas/alerts` ([alerts/route.ts](../../apps/atlas/app/api/v1/atlas/alerts/route.ts))
  - `/api/cron/atlas/alerts` ([cron/atlas/alerts/route.ts](../../apps/atlas/app/api/cron/atlas/alerts/route.ts)) + [alerts-evaluator.ts](../../apps/atlas/lib/server/alerts-evaluator.ts) (`computeWatchDelta`, `evaluateAtlasWatches`, optional SMTP email via `nodemailer` failing cleanly to `email_status = 'skipped'` when `SMTP_HOST` is absent).

### Interactive Watch & Alerts UI (`apps/atlas`)
- Added `"Watch micro-market"` / `"Watching market"` toggle in [detail-panel.tsx](../../apps/atlas/components/atlas/detail-panel.tsx).
- Created [alerts-panel.tsx](../../apps/atlas/components/atlas/alerts-panel.tsx) and wired **"Alerts (N)"** button + drawer inside [atlas-app.tsx](../../apps/atlas/components/atlas/atlas-app.tsx).

---

## 2. Verification Results

| Check | Scope | Result |
|---|---|---|
| `pnpm check:migrations` + `supabase db push` + `db:types` | Migration `20261206000400` on `Rushil-dev` | Passed (`22` files, `0` errors) |
| `pnpm vitest run packages/shared apps/atlas` | Contracts, watches, evaluator & cron guard tests | Passed (`27` files, `466` tests) |
| `pnpm -F @noesis/rls-tests exec vitest run src/atlas.test.ts` | Live Atlas + watch/alert RLS enforcement on `Rushil-dev` | Passed (`51 passed \| 1 skipped` out of `52`) |
| `pnpm -F atlas lint` + `typecheck` + `check:string-sql` + `check:no-hex` | Static & type safety gates | Passed (`0` errors, `0` hex findings) |

