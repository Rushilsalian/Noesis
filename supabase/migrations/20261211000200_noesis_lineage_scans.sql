-- Lineage hosted scans (docs/specs/lineage-platform.md section 7, M8). Not pushed: review first.
--
-- 1. noesis_lineage_scans (RLS: member select, editor write; column-level grants for noesis_app).
-- 2. noesis_lineage_reports: workspace-member select policy + workspace index.
-- 3. noesis_lineage_fail_stale_scans (cron, service_role only).
-- 4. noesis_lineage_usage: now counts the real table; parse failures (parse_failed, parse_timeout) do not
--    count toward the monthly hosted quota (founder decision).
-- 5. noesis_lineage_user_free_hosted_scans: per-user hosted scans this month across free-plan workspaces
--    (security finding L2).
--
-- Precondition (verified read-only on dev): PostgreSQL 17, so `on delete set null (column_list)` is available.
-- noesis_datasources already has unique (id, workspace_id) as noesis_datasources_id_workspace_uniq
-- (migration 20261202000200), which the composite FK uses; no second unique constraint is added.

-- 1. Table ----------------------------------------------------------------------
create table if not exists public.noesis_lineage_scans (
  id             uuid primary key default gen_random_uuid(),
  workspace_id   uuid not null references public.noesis_workspaces (id) on delete cascade,
  created_by     uuid references public.noesis_users (id) on delete set null,
  datasource_id  uuid,
  origin         text not null check (origin in ('hosted', 'upload')),
  label          text not null check (char_length(label) between 1 and 120),
  dialect        text,
  status         text not null default 'queued'
                   -- 'uploading' = an origin 'upload' row whose file is not uploaded yet; it never holds the one-active slot.
                   check (status in ('queued', 'reading', 'parsing', 'uploading', 'ready', 'failed')),
  error_code     text,
  storage_path   text not null,
  catalog_path   text,
  -- Set when a parse step claims the scan (security review M1); a claim older than 90 s may be re-taken.
  parse_started_at timestamptz,
  size_bytes     bigint check (size_bytes is null or size_bytes between 1 and 20971520),
  sha256         text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  schema_version smallint not null default 1,
  object_count   integer check (object_count is null or object_count >= 0),
  parse_summary  jsonb,
  consent_version smallint,
  created_at     timestamptz not null default now(),
  finished_at    timestamptz,
  updated_at     timestamptz not null default now(),
  expires_at     timestamptz not null,
  constraint noesis_lineage_scans_storage_path_check
    check (storage_path = 'scans/' || workspace_id::text || '/' || id::text || '.json'),
  constraint noesis_lineage_scans_catalog_path_check
    check (catalog_path is null or catalog_path = 'catalogs/' || workspace_id::text || '/' || id::text || '.json'),
  constraint noesis_lineage_scans_hosted_consent_check
    check (origin <> 'hosted' or consent_version is not null),
  constraint noesis_lineage_scans_uploading_origin_check
    check (status <> 'uploading' or origin = 'upload'),
  constraint noesis_lineage_scans_datasource_fk
    foreign key (datasource_id, workspace_id)
    references public.noesis_datasources (id, workspace_id)
    on delete set null (datasource_id)
);

create index if not exists noesis_lineage_scans_workspace_idx
  on public.noesis_lineage_scans (workspace_id, created_at desc);
create index if not exists noesis_lineage_scans_datasource_idx
  on public.noesis_lineage_scans (datasource_id)
  where datasource_id is not null;
create index if not exists noesis_lineage_scans_month_idx
  on public.noesis_lineage_scans (workspace_id, created_at)
  where origin = 'hosted';
create unique index if not exists noesis_lineage_scans_one_active_idx
  on public.noesis_lineage_scans (workspace_id)
  where status in ('queued', 'reading', 'parsing');
create index if not exists noesis_lineage_scans_expires_idx
  on public.noesis_lineage_scans (expires_at);
-- Per-user monthly count (noesis_lineage_user_free_hosted_scans).
create index if not exists noesis_lineage_scans_creator_month_idx
  on public.noesis_lineage_scans (created_by, created_at)
  where origin = 'hosted';

drop trigger if exists noesis_lineage_scans_updated_at on public.noesis_lineage_scans;
create trigger noesis_lineage_scans_updated_at
  before update on public.noesis_lineage_scans
  for each row execute function public.noesis_set_updated_at();

alter table public.noesis_lineage_scans enable row level security;
revoke all on public.noesis_lineage_scans from anon, authenticated, noesis_app;
grant select, delete on public.noesis_lineage_scans to noesis_app;
grant insert (
  id, workspace_id, created_by, datasource_id, origin, label, dialect, status,
  storage_path, catalog_path, size_bytes, sha256, schema_version, object_count,
  parse_summary, consent_version, expires_at
) on public.noesis_lineage_scans to noesis_app;
grant update (
  label, dialect, status, error_code, catalog_path, size_bytes, sha256, schema_version,
  object_count, parse_summary, finished_at, parse_started_at
) on public.noesis_lineage_scans to noesis_app;
grant select, insert, update, delete on public.noesis_lineage_scans to service_role;

drop policy if exists noesis_lineage_scans_member_select on public.noesis_lineage_scans;
create policy noesis_lineage_scans_member_select on public.noesis_lineage_scans
  for select to noesis_app
  using (public.noesis_is_member(workspace_id, 'viewer'));

drop policy if exists noesis_lineage_scans_editor_insert on public.noesis_lineage_scans;
create policy noesis_lineage_scans_editor_insert on public.noesis_lineage_scans
  for insert to noesis_app
  with check (
    public.noesis_is_member(workspace_id, 'editor')
    and created_by = nullif(pg_catalog.current_setting('noesis.user_id', true), '')::uuid
  );

drop policy if exists noesis_lineage_scans_editor_update on public.noesis_lineage_scans;
create policy noesis_lineage_scans_editor_update on public.noesis_lineage_scans
  for update to noesis_app
  using (public.noesis_is_member(workspace_id, 'editor'))
  with check (public.noesis_is_member(workspace_id, 'editor'));

drop policy if exists noesis_lineage_scans_editor_delete on public.noesis_lineage_scans;
create policy noesis_lineage_scans_editor_delete on public.noesis_lineage_scans
  for delete to noesis_app
  using (public.noesis_is_member(workspace_id, 'editor'));

-- 2. Workspace reports -------------------------------------------------------------
-- Existing owner_select policy stays (permissive policies are OR'd); user-owned reports are grandfathered.
drop policy if exists noesis_lineage_reports_workspace_member_select on public.noesis_lineage_reports;
create policy noesis_lineage_reports_workspace_member_select on public.noesis_lineage_reports
  for select to noesis_app
  using (workspace_id is not null and public.noesis_is_member(workspace_id, 'viewer'));

create index if not exists noesis_lineage_reports_workspace_idx
  on public.noesis_lineage_reports (workspace_id, created_at desc);

-- 3. Stale scan cron -----------------------------------------------------------------
create or replace function public.noesis_lineage_fail_stale_scans(p_minutes int default 15)
returns table (catalog_path text)
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_minutes is null or p_minutes < 1 then
    raise exception 'invalid_arguments' using errcode = 'invalid_parameter_value';
  end if;

  -- Returns the catalog objects of the scans it fails, so the caller deletes them right away
  -- (consent promise: catalogs do not outlive their scan; security review M4).
  return query
  with stale as (
    select s.id, s.catalog_path as old_catalog_path
    from public.noesis_lineage_scans s
    where s.status in ('queued', 'reading', 'parsing')
      and s.updated_at < pg_catalog.now() - pg_catalog.make_interval(mins => p_minutes)
    for update
  )
  update public.noesis_lineage_scans s
  set status = 'failed',
      error_code = 'stale_timeout',
      catalog_path = null,
      finished_at = pg_catalog.now()
  from stale
  where s.id = stale.id
  returning stale.old_catalog_path;
end;
$$;

revoke execute on function public.noesis_lineage_fail_stale_scans(int) from public, anon, authenticated, noesis_app;
grant execute on function public.noesis_lineage_fail_stale_scans(int) to service_role;

-- 4. Usage counts ------------------------------------------------------------------------
-- Same security model as M7: membership check first, counts only. The table now exists, so it is counted
-- statically. Hosted scans that failed with parse_failed / parse_timeout do not count toward the monthly
-- hosted quota; other failures do.
create or replace function public.noesis_lineage_usage(
  p_workspace_id uuid,
  p_month_start  timestamptz
)
returns table (
  hosted_scans_month  integer,
  datasource_count    integer,
  stored_scan_count   integer,
  private_report_count integer,
  member_count        integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- Caller must belong to the workspace (noesis.user_id comes from withUserRls).
  if p_workspace_id is null or not public.noesis_is_member(p_workspace_id, 'viewer') then
    raise exception 'noesis_not_member' using errcode = '42501';
  end if;

  select pg_catalog.count(*)::integer into datasource_count
  from public.noesis_datasources d
  where d.workspace_id = p_workspace_id
    and d.type <> 'demo'::public.noesis_datasource_type;

  select pg_catalog.count(*)::integer into private_report_count
  from public.noesis_lineage_reports r
  where r.workspace_id = p_workspace_id
    and r.visibility = 'private';

  select pg_catalog.count(*)::integer into member_count
  from public.noesis_workspace_members m
  where m.workspace_id = p_workspace_id;

  select pg_catalog.count(*)::integer into hosted_scans_month
  from public.noesis_lineage_scans s
  where s.workspace_id = p_workspace_id
    and s.origin = 'hosted'
    and s.created_at >= p_month_start
    and not (s.status = 'failed' and s.error_code in ('parse_failed', 'parse_timeout'));

  select pg_catalog.count(*)::integer into stored_scan_count
  from public.noesis_lineage_scans s
  where s.workspace_id = p_workspace_id
    and s.status <> 'failed';  -- pending uploads count too (security review M3)

  return next;
end;
$$;

revoke execute on function public.noesis_lineage_usage(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.noesis_lineage_usage(uuid, timestamptz) to noesis_app;

-- 5. Per-user free-plan hosted scans (security finding L2) -----------------------------------
-- Hosted scans the current user (noesis.user_id) created since p_month_start in workspaces without an
-- active/grace Lineage subscription, so one user cannot multiply the free quota across workspaces.
-- Same quota exclusion as noesis_lineage_usage. Returns a count only.
create or replace function public.noesis_lineage_user_free_hosted_scans(
  p_month_start timestamptz
)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user  uuid := nullif(pg_catalog.current_setting('noesis.user_id', true), '')::uuid;
  v_count integer;
begin
  if v_user is null or p_month_start is null then
    return 0;
  end if;

  select pg_catalog.count(*)::integer into v_count
  from public.noesis_lineage_scans s
  where s.created_by = v_user
    and s.origin = 'hosted'
    and s.created_at >= p_month_start
    and not (s.status = 'failed' and s.error_code in ('parse_failed', 'parse_timeout'))
    and not exists (
      select 1
      from public.noesis_subscriptions sub
      where sub.workspace_id = s.workspace_id
        and sub.product_slug = 'lineage'
        and sub.status in ('active', 'grace')
    );

  return v_count;
end;
$$;

revoke execute on function public.noesis_lineage_user_free_hosted_scans(timestamptz) from public, anon, authenticated;
grant execute on function public.noesis_lineage_user_free_hosted_scans(timestamptz) to noesis_app;
