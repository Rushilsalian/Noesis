-- Phase 5.2: Custom email-code auth, sessions, user migration, and noesis_app RLS.
-- Spec: docs/specs/custom-auth-upi.md
-- Shared Supabase project: only `noesis_*` objects (excluding co-tenant `noesis_patchwire_*`) are touched.
-- `auth.users` is read-only (never altered or deleted).

-- 1. Ensure NOLOGIN, NOBYPASSRLS role `noesis_app` exists --------------------
do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'noesis_app') then
    create role noesis_app nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
  end if;
end
$$;

grant usage on schema public to noesis_app;

-- 2. Custom auth tables (RLS enabled) ----------------------------------------
create table if not exists public.noesis_users (
  id                uuid primary key default gen_random_uuid(),
  email             extensions.citext unique not null,
  name              text,
  is_platform_admin boolean not null default false,
  email_verified_at timestamptz,
  created_at        timestamptz not null default now(),
  last_sign_in_at   timestamptz,
  disabled_at       timestamptz
);

alter table public.noesis_users enable row level security;
revoke all on public.noesis_users from anon, authenticated, noesis_app;
grant select (id, email, name, is_platform_admin, email_verified_at, created_at, last_sign_in_at, disabled_at)
  on public.noesis_users to noesis_app;

drop policy if exists noesis_users_self_select on public.noesis_users;
create policy noesis_users_self_select on public.noesis_users
  for select to noesis_app
  using (id = nullif(pg_catalog.current_setting('noesis.user_id', true), '')::uuid);

create table if not exists public.noesis_auth_codes (
  id              uuid primary key default gen_random_uuid(),
  email           extensions.citext not null,
  code_hash       text not null,
  link_token_hash text unique,
  purpose         text not null check (purpose in ('sign_in', 'verify_email')),
  expires_at      timestamptz not null,
  attempts        integer not null default 0 check (attempts >= 0),
  consumed_at     timestamptz,
  ip_hash         text,
  created_at      timestamptz not null default now()
);

create index if not exists noesis_auth_codes_email_created_idx
  on public.noesis_auth_codes (email, created_at desc);

alter table public.noesis_auth_codes enable row level security;
revoke all on public.noesis_auth_codes from anon, authenticated, noesis_app;

create table if not exists public.noesis_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.noesis_users (id) on delete cascade,
  token_hash   text not null unique,
  purpose      text not null check (purpose in ('web', 'cli')),
  scopes       text[] not null default '{}',
  name         text,
  token_prefix text,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at   timestamptz not null,
  ip_hash      text,
  user_agent   text,
  revoked_at   timestamptz
);

create index if not exists noesis_sessions_user_idx
  on public.noesis_sessions (user_id, created_at desc);

alter table public.noesis_sessions enable row level security;
revoke all on public.noesis_sessions from anon, authenticated, noesis_app;

-- 3. User migration from auth.users (read-only on auth.users, preserves UUIDs)
insert into public.noesis_users (id, email, name, email_verified_at, created_at, last_sign_in_at)
select
  u.id,
  coalesce(nullif(pg_catalog.btrim(u.email), ''), u.id::text || '@migrated.invalid')::extensions.citext,
  coalesce(
    nullif(pg_catalog.btrim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(pg_catalog.btrim(u.raw_user_meta_data ->> 'name'), '')
  ),
  u.email_confirmed_at,
  coalesce(u.created_at, pg_catalog.now()),
  u.last_sign_in_at
from auth.users u
where u.id in (
  select created_by from public.noesis_workspaces where created_by is not null
  union select user_id from public.noesis_workspace_members
  union select created_by from public.noesis_api_keys where created_by is not null
  union select revoked_by from public.noesis_api_keys where revoked_by is not null
  union select created_by from public.noesis_dashboards where created_by is not null
  union select owner_id from public.noesis_lineage_reports
  union select user_id from public.noesis_cli_tokens
  union select user_id from public.noesis_cli_device_codes where user_id is not null
  union select owner_id from public.noesis_lineage_report_events
  union select created_by from public.noesis_embed_origins where created_by is not null
  union select created_by from public.noesis_subscriptions where created_by is not null
  union select created_by from public.noesis_report_schedules where created_by is not null
  union select submitted_by from public.noesis_manual_payments where submitted_by is not null
  union select user_id from public.noesis_atlas_watches
  union select user_id from public.noesis_atlas_alerts
)
on conflict (id) do nothing;

-- 4. Re-point all Noesis foreign keys from auth.users(id) to noesis_users(id)
alter table public.noesis_workspaces
  drop constraint if exists noesis_workspaces_created_by_fkey,
  add constraint noesis_workspaces_created_by_fkey
    foreign key (created_by) references public.noesis_users (id) on delete set null;

alter table public.noesis_workspace_members
  drop constraint if exists noesis_workspace_members_user_id_fkey,
  add constraint noesis_workspace_members_user_id_fkey
    foreign key (user_id) references public.noesis_users (id) on delete cascade;

alter table public.noesis_api_keys
  drop constraint if exists noesis_api_keys_created_by_fkey,
  drop constraint if exists noesis_api_keys_revoked_by_fkey,
  add constraint noesis_api_keys_created_by_fkey
    foreign key (created_by) references public.noesis_users (id) on delete set null,
  add constraint noesis_api_keys_revoked_by_fkey
    foreign key (revoked_by) references public.noesis_users (id) on delete set null;

alter table public.noesis_dashboards
  drop constraint if exists noesis_dashboards_created_by_fkey,
  add constraint noesis_dashboards_created_by_fkey
    foreign key (created_by) references public.noesis_users (id) on delete set null;

alter table public.noesis_lineage_reports
  drop constraint if exists noesis_lineage_reports_owner_id_fkey,
  add constraint noesis_lineage_reports_owner_id_fkey
    foreign key (owner_id) references public.noesis_users (id) on delete cascade;

alter table public.noesis_cli_tokens
  drop constraint if exists noesis_cli_tokens_user_id_fkey,
  add constraint noesis_cli_tokens_user_id_fkey
    foreign key (user_id) references public.noesis_users (id) on delete cascade;

alter table public.noesis_cli_device_codes
  drop constraint if exists noesis_cli_device_codes_user_id_fkey,
  add constraint noesis_cli_device_codes_user_id_fkey
    foreign key (user_id) references public.noesis_users (id) on delete cascade;

alter table public.noesis_lineage_report_events
  drop constraint if exists noesis_lineage_report_events_owner_id_fkey,
  add constraint noesis_lineage_report_events_owner_id_fkey
    foreign key (owner_id) references public.noesis_users (id) on delete cascade;

alter table public.noesis_embed_origins
  drop constraint if exists noesis_embed_origins_created_by_fkey,
  add constraint noesis_embed_origins_created_by_fkey
    foreign key (created_by) references public.noesis_users (id) on delete set null;

alter table public.noesis_subscriptions
  drop constraint if exists noesis_subscriptions_created_by_fkey,
  add constraint noesis_subscriptions_created_by_fkey
    foreign key (created_by) references public.noesis_users (id) on delete set null;

alter table public.noesis_report_schedules
  drop constraint if exists noesis_report_schedules_created_by_fkey,
  add constraint noesis_report_schedules_created_by_fkey
    foreign key (created_by) references public.noesis_users (id) on delete set null;

alter table public.noesis_manual_payments
  drop constraint if exists noesis_manual_payments_submitted_by_fkey,
  add constraint noesis_manual_payments_submitted_by_fkey
    foreign key (submitted_by) references public.noesis_users (id) on delete set null;

alter table public.noesis_atlas_watches
  drop constraint if exists noesis_atlas_watches_user_id_fkey,
  add constraint noesis_atlas_watches_user_id_fkey
    foreign key (user_id) references public.noesis_users (id) on delete cascade;

alter table public.noesis_atlas_alerts
  drop constraint if exists noesis_atlas_alerts_user_id_fkey,
  add constraint noesis_atlas_alerts_user_id_fkey
    foreign key (user_id) references public.noesis_users (id) on delete cascade;

-- 5. Replace auth.uid() in functions and RLS policies -----------------------
create or replace function public.noesis_is_member(
  ws uuid,
  min_role public.noesis_member_role default 'viewer'
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.noesis_workspace_members m
    where m.workspace_id = ws
      and m.user_id = nullif(pg_catalog.current_setting('noesis.user_id', true), '')::uuid
      and m.role <= min_role
  );
$$;

create or replace function public.noesis_create_workspace(
  p_name  text,
  p_slug  text,
  p_owner uuid
)
returns public.noesis_workspaces
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_ws       public.noesis_workspaces;
  v_count    integer;
  v_caller   uuid := nullif(pg_catalog.current_setting('noesis.user_id', true), '')::uuid;
begin
  if p_owner is null then
    raise exception 'noesis_owner_required' using errcode = '22004';
  end if;

  if v_caller is not null and v_caller <> p_owner then
    raise exception 'noesis_owner_mismatch' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('noesis_create_workspace:' || p_owner::text, 0));

  select count(*) into v_count
  from public.noesis_workspace_members m
  where m.user_id = p_owner
    and m.role = 'owner';

  if v_count >= 10 then
    raise exception 'noesis_workspace_limit' using errcode = 'P0001';
  end if;

  insert into public.noesis_workspaces (name, slug, created_by)
  values (p_name, p_slug, p_owner)
  returning * into v_ws;

  insert into public.noesis_workspace_members (workspace_id, user_id, role)
  values (v_ws.id, p_owner, 'owner');

  return v_ws;
end;
$$;

revoke execute on function public.noesis_create_workspace(text, text, uuid) from public, anon, authenticated;
grant execute on function public.noesis_create_workspace(text, text, uuid) to service_role;

-- Revoke all privileges from anon and authenticated on all Noesis tables (excluding co-tenant patchwire)
do $$
declare
  t record;
begin
  for t in
    select tablename
    from pg_catalog.pg_tables
    where schemaname = 'public'
      and tablename like 'noesis\_%'
      and tablename not like 'noesis\_patchwire\_%'
  loop
    execute format('revoke all on public.%I from anon, authenticated, noesis_app', t.tablename);
  end loop;
end
$$;

-- Least-privilege grants + policies for `noesis_app`
grant select on public.noesis_workspaces to noesis_app;
grant update (name) on public.noesis_workspaces to noesis_app;
drop policy if exists noesis_workspaces_select on public.noesis_workspaces;
create policy noesis_workspaces_select on public.noesis_workspaces
  for select to noesis_app using (public.noesis_is_member(id));
drop policy if exists noesis_workspaces_update on public.noesis_workspaces;
create policy noesis_workspaces_update on public.noesis_workspaces
  for update to noesis_app
  using (public.noesis_is_member(id, 'admin'))
  with check (public.noesis_is_member(id, 'admin'));

grant select on public.noesis_workspace_members to noesis_app;
drop policy if exists noesis_members_select on public.noesis_workspace_members;
create policy noesis_members_select on public.noesis_workspace_members
  for select to noesis_app using (public.noesis_is_member(workspace_id));

grant select on public.noesis_datasets to noesis_app;
drop policy if exists noesis_datasets_select on public.noesis_datasets;
create policy noesis_datasets_select on public.noesis_datasets
  for select to noesis_app using (public.noesis_is_member(workspace_id));

grant select on public.noesis_dashboards to noesis_app;
drop policy if exists noesis_dashboards_select on public.noesis_dashboards;
create policy noesis_dashboards_select on public.noesis_dashboards
  for select to noesis_app using (public.noesis_is_member(workspace_id));

grant select on public.noesis_charts to noesis_app;
drop policy if exists noesis_charts_select on public.noesis_charts;
create policy noesis_charts_select on public.noesis_charts
  for select to noesis_app using (
    exists (
      select 1 from public.noesis_dashboards d
      where d.id = dashboard_id and public.noesis_is_member(d.workspace_id)
    )
  );

grant select on public.noesis_lineage_reports to noesis_app;
drop policy if exists noesis_lineage_public_select on public.noesis_lineage_reports;
drop policy if exists noesis_lineage_reports_owner_select on public.noesis_lineage_reports;
create policy noesis_lineage_reports_owner_select on public.noesis_lineage_reports
  for select to noesis_app
  using (owner_id = nullif(pg_catalog.current_setting('noesis.user_id', true), '')::uuid);

grant select on public.noesis_subscriptions to noesis_app;
drop policy if exists noesis_subscriptions_select on public.noesis_subscriptions;
create policy noesis_subscriptions_select on public.noesis_subscriptions
  for select to noesis_app using (public.noesis_is_member(workspace_id, 'viewer'));

grant select on public.noesis_manual_payments to noesis_app;
drop policy if exists noesis_manual_payments_select on public.noesis_manual_payments;
create policy noesis_manual_payments_select on public.noesis_manual_payments
  for select to noesis_app using (public.noesis_is_member(workspace_id, 'viewer'));

grant select on public.noesis_report_schedules to noesis_app;
drop policy if exists noesis_report_schedules_select on public.noesis_report_schedules;
create policy noesis_report_schedules_select on public.noesis_report_schedules
  for select to noesis_app using (public.noesis_is_member(workspace_id, 'viewer'));

grant select on public.noesis_report_deliveries to noesis_app;
drop policy if exists noesis_report_deliveries_select on public.noesis_report_deliveries;
create policy noesis_report_deliveries_select on public.noesis_report_deliveries
  for select to noesis_app using (public.noesis_is_member(workspace_id, 'viewer'));

grant select, insert, update, delete on public.noesis_atlas_watches to noesis_app;
drop policy if exists noesis_atlas_watches_select on public.noesis_atlas_watches;
create policy noesis_atlas_watches_select on public.noesis_atlas_watches
  for select to noesis_app
  using (
    user_id = nullif(pg_catalog.current_setting('noesis.user_id', true), '')::uuid
    and public.noesis_is_member(workspace_id)
  );
drop policy if exists noesis_atlas_watches_insert on public.noesis_atlas_watches;
create policy noesis_atlas_watches_insert on public.noesis_atlas_watches
  for insert to noesis_app
  with check (
    user_id = nullif(pg_catalog.current_setting('noesis.user_id', true), '')::uuid
    and public.noesis_is_member(workspace_id)
  );
drop policy if exists noesis_atlas_watches_update on public.noesis_atlas_watches;
create policy noesis_atlas_watches_update on public.noesis_atlas_watches
  for update to noesis_app
  using (
    user_id = nullif(pg_catalog.current_setting('noesis.user_id', true), '')::uuid
    and public.noesis_is_member(workspace_id)
  )
  with check (
    user_id = nullif(pg_catalog.current_setting('noesis.user_id', true), '')::uuid
    and public.noesis_is_member(workspace_id)
  );
drop policy if exists noesis_atlas_watches_delete on public.noesis_atlas_watches;
create policy noesis_atlas_watches_delete on public.noesis_atlas_watches
  for delete to noesis_app
  using (
    user_id = nullif(pg_catalog.current_setting('noesis.user_id', true), '')::uuid
    and public.noesis_is_member(workspace_id)
  );

grant select, update on public.noesis_atlas_alerts to noesis_app;
drop policy if exists noesis_atlas_alerts_select on public.noesis_atlas_alerts;
create policy noesis_atlas_alerts_select on public.noesis_atlas_alerts
  for select to noesis_app
  using (
    user_id = nullif(pg_catalog.current_setting('noesis.user_id', true), '')::uuid
    and public.noesis_is_member(workspace_id)
  );
drop policy if exists noesis_atlas_alerts_update on public.noesis_atlas_alerts;
create policy noesis_atlas_alerts_update on public.noesis_atlas_alerts
  for update to noesis_app
  using (
    user_id = nullif(pg_catalog.current_setting('noesis.user_id', true), '')::uuid
    and public.noesis_is_member(workspace_id)
  )
  with check (
    user_id = nullif(pg_catalog.current_setting('noesis.user_id', true), '')::uuid
    and public.noesis_is_member(workspace_id)
  );

