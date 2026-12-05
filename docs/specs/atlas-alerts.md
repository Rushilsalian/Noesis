# Feature 6.7 Spec: Atlas Alerts in Watched Micro-Markets

**Status:** Approved (Phase 6 Autonomous Execution)  
**Target packages & apps:** `@noesis/shared`, `supabase/migrations`, `apps/atlas`, `tests/rls`

---

## 1. Goal & Scope

Let paid Atlas workspace members watch specific micro-markets (across Mumbai MMR and Bengaluru) for changes in mapped features, tagged housing flats, or upcoming completions, view triggered alerts directly inside Atlas, and optionally receive email notifications via Resend when `RESEND_API_KEY` is configured.

---

## 2. Database Schema & RLS (`20261206000400_noesis_atlas_alerts.sql`)

### Tables
1. `public.noesis_atlas_watches`
   - `id uuid primary key default gen_random_uuid()`
   - `workspace_id uuid not null references public.noesis_workspaces(id) on delete cascade`
   - `user_id uuid not null`
   - `micromarket_id uuid not null references public.noesis_atlas_micromarkets(id) on delete cascade`
   - `city text not null check (city in ('MMR', 'BLR'))`
   - `metric text not null check (metric in ('projects_total', 'units_launched', 'completions_due'))`
   - `min_delta integer not null default 1 check (min_delta between 1 and 100000)`
   - `email_enabled boolean not null default true`
   - `last_value integer`
   - `last_evaluated_at timestamptz`
   - `created_at timestamptz not null default now()`
   - `unique (workspace_id, user_id, micromarket_id, metric)`

2. `public.noesis_atlas_alerts`
   - `id uuid primary key default gen_random_uuid()`
   - `watch_id uuid not null references public.noesis_atlas_watches(id) on delete cascade`
   - `workspace_id uuid not null references public.noesis_workspaces(id) on delete cascade`
   - `user_id uuid not null`
   - `micromarket_id uuid not null references public.noesis_atlas_micromarkets(id) on delete cascade`
   - `city text not null check (city in ('MMR', 'BLR'))`
   - `metric text not null check (metric in ('projects_total', 'units_launched', 'completions_due'))`
   - `previous_value integer not null`
   - `current_value integer not null`
   - `delta integer not null`
   - `summary text not null check (char_length(summary) between 1 and 500)`
   - `email_status text not null default 'skipped' check (email_status in ('sent', 'skipped', 'failed'))`
   - `read_at timestamptz`
   - `created_at timestamptz not null default now()`

### RLS Policies
- Both tables enable Row Level Security cleanly:
  - `noesis_atlas_watches`: `select`, `insert`, `update`, `delete` allowed for authenticated users only where `user_id = (select auth.uid()) and public.noesis_is_member(workspace_id)`.
  - `noesis_atlas_alerts`: `select` and `update` (for marking `read_at`) allowed only where `user_id = (select auth.uid()) and public.noesis_is_member(workspace_id)`. Only `service_role` can insert alerts during cron evaluation.

---

## 3. Contracts (`@noesis/shared`)

Add strict schemas in `packages/shared/src/atlas.ts`:
- `AtlasWatchMetric`: `'projects_total' | 'units_launched' | 'completions_due'`
- `AtlasWatch`, `CreateAtlasWatchRequest`, `AtlasAlert`, `AtlasWatchesResponse`, `AtlasAlertsResponse`, `MarkAtlasAlertReadRequest`

---

## 4. Server Routes & Evaluator (`apps/atlas`)

1. `GET|POST|DELETE /api/v1/atlas/watches`:
   - Runs full Atlas guard pipeline: Zod query/body validation (`400`) -> session (`401`) -> concurrent rate-limit + membership/plan (`429`/`404`/`403`) -> watch CRUD scoped to `(workspaceId, userId)`.
2. `GET|PATCH /api/v1/atlas/alerts`:
   - Lists alerts + unread count for `(workspaceId, userId)`; `PATCH` marks `{ alertId }` (or all) `readAt`.
3. `GET /api/cron/atlas/alerts`:
   - Protected by `isCronAuthorised(authorization, process.env.CRON_SECRET)`.
   - Evaluates active watches against current `noesis_atlas_micromarket_summary` counts:
     - When `last_value IS NULL`, sets baseline `last_value = currentValue` without triggering false alert.
     - When `abs(currentValue - last_value) >= min_delta`, records a `noesis_atlas_alerts` event.
     - If `email_enabled` and `RESEND_API_KEY` is configured, sends concise email alert (otherwise records `email_status = 'skipped'`, zero errors).

---

## 5. UI (`apps/atlas`)

- **Detail Panel:** `"Watch micro-market"` toggle button (`aria-pressed`), creating or removing a default watch for the selected micro-market.
- **Alerts Drawer/Panel (`AlertsPanel`):** Accessible from header action bar (`Watched & alerts` badge showing unread count), allowing users to review triggered alerts, jump to watched micro-markets, mark alerts read, or unwatch.

---

## 6. Verification Plan
- `pnpm check:migrations` + push `20261206000400_noesis_atlas_alerts.sql` + `pnpm db:types`
- RLS test coverage in `tests/rls/src/atlas.test.ts` (cross-workspace isolation, outsider denial, user-only alert read/mark-read)
- Unit tests in `apps/atlas` covering watch routes, cron auth + delta evaluator (`baseline`, `triggered`, `skipped_email`), and fail-closed env handling
- `pnpm typecheck`, `pnpm lint`, `pnpm check:string-sql`, `pnpm check:no-hex`

