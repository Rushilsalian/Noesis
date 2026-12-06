-- Phase 6.2: Scheduled Email & PDF Reports for Embedded Dashboards.
-- Spec: docs/specs/scheduled-reports.md.
-- Shared Supabase project: every object prefixed `noesis_` with RLS enabled.

create table if not exists public.noesis_report_schedules (
  id             uuid primary key default gen_random_uuid(),
  workspace_id   uuid not null references public.noesis_workspaces (id) on delete cascade,
  dashboard_id   uuid not null references public.noesis_dashboards (id) on delete cascade,
  name           text not null check (char_length(btrim(name)) between 1 and 120),
  cadence        text not null check (cadence in ('daily', 'weekly', 'monthly')),
  hour_utc       integer not null default 8 check (hour_utc >= 0 and hour_utc <= 23),
  day_of_week    integer check (day_of_week is null or (day_of_week >= 0 and day_of_week <= 6)),
  day_of_month   integer check (day_of_month is null or (day_of_month >= 1 and day_of_month <= 28)),
  tenant_value   text not null check (char_length(btrim(tenant_value)) between 1 and 200),
  filter_values  jsonb not null default '{}'::jsonb,
  recipients     text[] not null check (cardinality(recipients) between 1 and 20),
  include_pdf    boolean not null default true,
  enabled        boolean not null default true,
  next_run_at    timestamptz not null,
  last_run_at    timestamptz,
  last_status    text check (last_status is null or last_status in ('sent', 'skipped', 'failed')),
  created_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists noesis_report_schedules_ws_dash_idx
  on public.noesis_report_schedules (workspace_id, dashboard_id, created_at desc);

create index if not exists noesis_report_schedules_due_idx
  on public.noesis_report_schedules (enabled, next_run_at)
  where enabled = true;

create or replace function public.noesis_report_schedule_check_workspace()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_dash_ws uuid;
begin
  select d.workspace_id into v_dash_ws
  from public.noesis_dashboards d
  where d.id = new.dashboard_id;

  if v_dash_ws is null or v_dash_ws <> new.workspace_id then
    raise exception 'cross_workspace_dashboard' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

drop trigger if exists noesis_report_schedules_same_workspace on public.noesis_report_schedules;
create trigger noesis_report_schedules_same_workspace
  before insert or update on public.noesis_report_schedules
  for each row execute function public.noesis_report_schedule_check_workspace();

drop trigger if exists noesis_report_schedules_updated_at on public.noesis_report_schedules;
create trigger noesis_report_schedules_updated_at
  before update on public.noesis_report_schedules
  for each row execute function public.noesis_set_updated_at();

alter table public.noesis_report_schedules enable row level security;
revoke all on public.noesis_report_schedules from anon, authenticated;
revoke truncate, references, trigger, maintain on public.noesis_report_schedules from anon, authenticated;
grant select on public.noesis_report_schedules to authenticated;

drop policy if exists noesis_report_schedules_select on public.noesis_report_schedules;
create policy noesis_report_schedules_select on public.noesis_report_schedules
  for select to authenticated
  using (public.noesis_is_member(workspace_id, 'viewer'));

create table if not exists public.noesis_report_deliveries (
  id              uuid primary key default gen_random_uuid(),
  schedule_id     uuid not null references public.noesis_report_schedules (id) on delete cascade,
  workspace_id    uuid not null references public.noesis_workspaces (id) on delete cascade,
  status          text not null check (status in ('sent', 'failed', 'unconfigured')),
  recipient_count integer not null check (recipient_count >= 0),
  pdf_bytes       integer not null default 0 check (pdf_bytes >= 0),
  error_code      text,
  delivered_at    timestamptz not null default now()
);

create index if not exists noesis_report_deliveries_sched_idx
  on public.noesis_report_deliveries (schedule_id, delivered_at desc);

alter table public.noesis_report_deliveries enable row level security;
revoke all on public.noesis_report_deliveries from anon, authenticated;
revoke truncate, references, trigger, maintain on public.noesis_report_deliveries from anon, authenticated;
grant select on public.noesis_report_deliveries to authenticated;

drop policy if exists noesis_report_deliveries_select on public.noesis_report_deliveries;
create policy noesis_report_deliveries_select on public.noesis_report_deliveries
  for select to authenticated
  using (public.noesis_is_member(workspace_id, 'viewer'));

