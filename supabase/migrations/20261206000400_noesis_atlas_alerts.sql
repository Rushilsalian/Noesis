-- Phase 6.7 (Noesis Atlas): Watched micro-markets and alert events.
-- Spec: docs/specs/atlas-alerts.md
-- Access: RLS enabled on both tables; members manage only their own watches and read/mark-read
-- their own alerts within workspaces they belong to. service_role inserts alert rows during cron runs.

create table public.noesis_atlas_watches (
  id                uuid        primary key default gen_random_uuid(),
  workspace_id      uuid        not null references public.noesis_workspaces (id) on delete cascade,
  user_id           uuid        not null,
  micromarket_id    uuid        not null references public.noesis_atlas_micromarkets (id) on delete cascade,
  city              text        not null check (city in ('MMR', 'BLR')),
  metric            text        not null check (metric in ('projects_total', 'units_launched', 'completions_due')),
  min_delta         integer     not null default 1 check (min_delta between 1 and 100000),
  email_enabled     boolean     not null default true,
  last_value        integer,
  last_evaluated_at timestamptz,
  created_at        timestamptz not null default now(),
  constraint noesis_atlas_watches_unique unique (workspace_id, user_id, micromarket_id, metric)
);

create index noesis_atlas_watches_ws_user_idx
  on public.noesis_atlas_watches (workspace_id, user_id);
create index noesis_atlas_watches_mm_idx
  on public.noesis_atlas_watches (micromarket_id);

alter table public.noesis_atlas_watches enable row level security;

create policy noesis_atlas_watches_select on public.noesis_atlas_watches
  for select to authenticated
  using (user_id = (select auth.uid()) and public.noesis_is_member(workspace_id));

create policy noesis_atlas_watches_insert on public.noesis_atlas_watches
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.noesis_is_member(workspace_id));

create policy noesis_atlas_watches_update on public.noesis_atlas_watches
  for update to authenticated
  using (user_id = (select auth.uid()) and public.noesis_is_member(workspace_id))
  with check (user_id = (select auth.uid()) and public.noesis_is_member(workspace_id));

create policy noesis_atlas_watches_delete on public.noesis_atlas_watches
  for delete to authenticated
  using (user_id = (select auth.uid()) and public.noesis_is_member(workspace_id));

create table public.noesis_atlas_alerts (
  id             uuid        primary key default gen_random_uuid(),
  watch_id       uuid        not null references public.noesis_atlas_watches (id) on delete cascade,
  workspace_id   uuid        not null references public.noesis_workspaces (id) on delete cascade,
  user_id        uuid        not null,
  micromarket_id uuid        not null references public.noesis_atlas_micromarkets (id) on delete cascade,
  city           text        not null check (city in ('MMR', 'BLR')),
  metric         text        not null check (metric in ('projects_total', 'units_launched', 'completions_due')),
  previous_value integer     not null,
  current_value  integer     not null,
  delta          integer     not null,
  summary        text        not null check (pg_catalog.char_length(summary) between 1 and 500),
  email_status   text        not null default 'skipped' check (email_status in ('sent', 'skipped', 'failed')),
  read_at        timestamptz,
  created_at     timestamptz not null default now()
);

create index noesis_atlas_alerts_ws_user_idx
  on public.noesis_atlas_alerts (workspace_id, user_id, created_at desc);
create index noesis_atlas_alerts_watch_idx
  on public.noesis_atlas_alerts (watch_id);

alter table public.noesis_atlas_alerts enable row level security;

create policy noesis_atlas_alerts_select on public.noesis_atlas_alerts
  for select to authenticated
  using (user_id = (select auth.uid()) and public.noesis_is_member(workspace_id));

create policy noesis_atlas_alerts_update on public.noesis_atlas_alerts
  for update to authenticated
  using (user_id = (select auth.uid()) and public.noesis_is_member(workspace_id))
  with check (user_id = (select auth.uid()) and public.noesis_is_member(workspace_id));

revoke all on public.noesis_atlas_watches from anon;
revoke all on public.noesis_atlas_alerts from anon;
grant select, insert, update, delete on public.noesis_atlas_watches to authenticated;
grant select, update on public.noesis_atlas_alerts to authenticated;

