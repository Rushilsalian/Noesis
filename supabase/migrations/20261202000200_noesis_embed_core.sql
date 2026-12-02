-- Phase 2 Noesis Embed core (docs/specs/embed-core.md section 5).
-- Writes to datasets, dashboards and charts move to server route handlers (service role):
-- validation, same-workspace checks, version bumps and cache invalidation must be server-side.
-- RLS select policies stay; client write privileges and write policies are removed.
-- Requires 20261202000100 (enum value 'demo') to be committed.

-- 1. noesis_datasources (server-only: RLS on, no policies) --------------------
alter table public.noesis_datasources
  alter column secret_ciphertext drop not null,
  add column if not exists config_version integer not null default 1;

alter table public.noesis_datasources
  drop constraint if exists noesis_datasources_secret_by_type,
  drop constraint if exists noesis_datasources_secret_format,
  drop constraint if exists noesis_datasources_config_version_check,
  drop constraint if exists noesis_datasources_id_workspace_uniq;

alter table public.noesis_datasources
  add constraint noesis_datasources_secret_by_type
    check ((type = 'demo') = (secret_ciphertext is null)),
  add constraint noesis_datasources_secret_format
    check (secret_ciphertext is null or secret_ciphertext ~ '^v[0-9]+\.'),
  add constraint noesis_datasources_config_version_check
    check (config_version >= 1),
  add constraint noesis_datasources_id_workspace_uniq
    unique (id, workspace_id);

-- A datasource's type is immutable. Otherwise a dataset created on a postgres datasource
-- (any source_ref) could be pointed at the demo database by flipping the type to 'demo'
-- and bypass noesis_datasets_enforce_demo_pin. To change type, delete and recreate.
create or replace function public.noesis_datasources_type_immutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.type is distinct from old.type then
    raise exception 'datasource type cannot be changed'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.noesis_datasources_type_immutable() from public, anon, authenticated;

drop trigger if exists noesis_datasources_type_immutable on public.noesis_datasources;
create trigger noesis_datasources_type_immutable before update on public.noesis_datasources
  for each row execute function public.noesis_datasources_type_immutable();

-- One demo datasource per workspace.
create unique index if not exists noesis_datasources_demo_uniq
  on public.noesis_datasources (workspace_id) where type = 'demo';

-- 2. noesis_datasets ----------------------------------------------------------
alter table public.noesis_datasets
  add column if not exists embeddable          boolean not null default false,
  add column if not exists tenant_column_type  text,
  add column if not exists cache_ttl_seconds   integer not null default 600;

alter table public.noesis_datasets
  drop constraint if exists noesis_datasets_tenant_column_type_check,
  drop constraint if exists noesis_datasets_cache_ttl_check,
  drop constraint if exists noesis_datasets_embeddable_needs_tenant,
  drop constraint if exists noesis_datasets_source_kind_table_only,
  drop constraint if exists noesis_datasets_id_workspace_uniq,
  drop constraint if exists noesis_datasets_datasource_workspace_fk;

alter table public.noesis_datasets
  add constraint noesis_datasets_tenant_column_type_check
    check (tenant_column_type in ('string', 'integer', 'uuid')),
  add constraint noesis_datasets_cache_ttl_check
    check (cache_ttl_seconds between 0 and 86400),
  add constraint noesis_datasets_embeddable_needs_tenant
    check (not embeddable or (tenant_column is not null and tenant_column_type is not null)),
  -- Phase 2: custom-SQL datasets are rejected (spec Q3).
  add constraint noesis_datasets_source_kind_table_only
    check (source_kind = 'table'),
  add constraint noesis_datasets_id_workspace_uniq
    unique (id, workspace_id),
  -- A dataset can only point at a datasource of its own workspace.
  add constraint noesis_datasets_datasource_workspace_fk
    foreign key (datasource_id, workspace_id)
    references public.noesis_datasources (id, workspace_id) on delete restrict;

-- Bump `version` when anything that changes query results or compilation changes.
create or replace function public.noesis_datasets_bump_version()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.datasource_id        is distinct from old.datasource_id
     or new.source_kind       is distinct from old.source_kind
     or new.source_ref        is distinct from old.source_ref
     or new.dimensions        is distinct from old.dimensions
     or new.measures          is distinct from old.measures
     or new.tenant_column     is distinct from old.tenant_column
     or new.tenant_column_type is distinct from old.tenant_column_type
     or new.default_filters   is distinct from old.default_filters
  then
    new.version = old.version + 1;
  end if;
  return new;
end;
$$;
revoke execute on function public.noesis_datasets_bump_version() from public, anon, authenticated;

drop trigger if exists noesis_datasets_bump_version on public.noesis_datasets;
create trigger noesis_datasets_bump_version before update on public.noesis_datasets
  for each row execute function public.noesis_datasets_bump_version();

-- Backstop: a demo datasource may only expose the two demo tables. Routes and the shared
-- contract enforce the same pin; this stops service-role code paths from bypassing it.
-- source_ref is JSON text of {schema, table} (TableRef), never a dotted string; both the
-- JSON form and the dotted form are accepted here so neither representation can slip through.
create or replace function public.noesis_datasets_enforce_demo_pin()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_type   public.noesis_datasource_type;
  v_schema text;
  v_table  text;
begin
  select s.type into v_type
  from public.noesis_datasources s
  where s.id = new.datasource_id and s.workspace_id = new.workspace_id;

  -- Fail closed: a dataset whose datasource cannot be found (or is in another workspace) is invalid.
  if v_type is null then
    raise exception 'datasource not found for dataset'
      using errcode = '23503';
  end if;

  if v_type is distinct from 'demo'::public.noesis_datasource_type then
    return new;
  end if;

  begin
    v_schema := (new.source_ref::jsonb) ->> 'schema';
    v_table  := (new.source_ref::jsonb) ->> 'table';
  exception when others then
    v_schema := null;
    v_table  := null;
  end;

  if v_schema is distinct from 'public'
     or v_table is null
     or v_table not in ('noesis_demo_customers', 'noesis_demo_orders')
  then
    if new.source_ref not in ('public.noesis_demo_customers', 'public.noesis_demo_orders') then
      raise exception 'demo datasource may only use the noesis demo tables'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.noesis_datasets_enforce_demo_pin() from public, anon, authenticated;

drop trigger if exists noesis_datasets_enforce_demo_pin on public.noesis_datasets;
create trigger noesis_datasets_enforce_demo_pin before insert or update on public.noesis_datasets
  for each row execute function public.noesis_datasets_enforce_demo_pin();

-- 3. noesis_dashboards --------------------------------------------------------
alter table public.noesis_dashboards
  add column if not exists version            integer not null default 1,
  add column if not exists published_spec     jsonb,
  add column if not exists published_version  integer;

alter table public.noesis_dashboards
  drop constraint if exists noesis_dashboards_published_has_spec,
  drop constraint if exists noesis_dashboards_id_workspace_uniq;

-- Phase 3 embeds read only published_spec.
alter table public.noesis_dashboards
  add constraint noesis_dashboards_published_has_spec
    check (status <> 'published' or published_spec is not null),
  add constraint noesis_dashboards_id_workspace_uniq
    unique (id, workspace_id);

-- 4. noesis_charts: denormalised workspace_id so composite FKs block cross-workspace links
alter table public.noesis_charts
  add column if not exists workspace_id uuid;

update public.noesis_charts c
  set workspace_id = d.workspace_id
  from public.noesis_dashboards d
  where d.id = c.dashboard_id and c.workspace_id is null;

alter table public.noesis_charts alter column workspace_id set not null;

alter table public.noesis_charts
  drop constraint if exists noesis_charts_workspace_fk,
  drop constraint if exists noesis_charts_dashboard_workspace_fk,
  drop constraint if exists noesis_charts_dataset_workspace_fk,
  drop constraint if exists noesis_charts_type_check;

alter table public.noesis_charts
  add constraint noesis_charts_workspace_fk
    foreign key (workspace_id) references public.noesis_workspaces (id) on delete cascade,
  add constraint noesis_charts_dashboard_workspace_fk
    foreign key (dashboard_id, workspace_id)
    references public.noesis_dashboards (id, workspace_id) on delete cascade,
  add constraint noesis_charts_dataset_workspace_fk
    foreign key (dataset_id, workspace_id)
    references public.noesis_datasets (id, workspace_id) on delete restrict,
  add constraint noesis_charts_type_check
    check (chart_type in ('bar', 'line', 'area', 'pie', 'donut', 'kpi', 'table', 'combo'));

create index if not exists noesis_charts_dataset_idx on public.noesis_charts (dataset_id);

-- 5. noesis_query_cache -------------------------------------------------------
alter table public.noesis_query_cache
  add column if not exists datasource_id uuid,
  add column if not exists byte_size integer;

-- Composite FKs keep cache rows inside one workspace (MATCH SIMPLE: null datasource/dataset skips the check).
alter table public.noesis_query_cache
  drop constraint if exists noesis_query_cache_dataset_id_fkey,
  drop constraint if exists noesis_query_cache_dataset_workspace_fk,
  drop constraint if exists noesis_query_cache_datasource_workspace_fk;
alter table public.noesis_query_cache
  add constraint noesis_query_cache_dataset_workspace_fk
    foreign key (dataset_id, workspace_id)
    references public.noesis_datasets (id, workspace_id) on delete cascade,
  add constraint noesis_query_cache_datasource_workspace_fk
    foreign key (datasource_id, workspace_id)
    references public.noesis_datasources (id, workspace_id) on delete cascade;

create index if not exists noesis_query_cache_datasource_idx on public.noesis_query_cache (datasource_id);

-- 6. noesis_query_log ---------------------------------------------------------
alter table public.noesis_query_log
  add column if not exists datasource_id uuid,
  add column if not exists sql_hash text;

alter table public.noesis_query_log
  drop constraint if exists noesis_query_log_sql_hash_check;
alter table public.noesis_query_log
  add constraint noesis_query_log_sql_hash_check check (sql_hash ~ '^[0-9a-f]{64}$');

create index if not exists noesis_query_log_created_idx on public.noesis_query_log (created_at);

-- 7. noesis_query_log_daily (rollup; server-only) -----------------------------
create table public.noesis_query_log_daily (
  id               bigint generated always as identity primary key,
  workspace_id     uuid not null references public.noesis_workspaces (id) on delete cascade,
  day              date not null,
  dataset_id       uuid,
  source           text not null check (source in ('console', 'embed', 'api')),
  query_count      integer not null default 0,
  error_count      integer not null default 0,
  timeout_count    integer not null default 0,
  cache_hits       integer not null default 0,
  row_count_sum    bigint  not null default 0,
  latency_p50_ms   integer,
  latency_p95_ms   integer,
  constraint noesis_query_log_daily_key
    unique nulls not distinct (workspace_id, day, dataset_id, source)
);
alter table public.noesis_query_log_daily enable row level security;

-- 8. Housekeeping functions (service_role only) -------------------------------
create or replace function public.noesis_purge_query_cache(p_limit integer default 5000)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  with doomed as (
    select c.cache_key
    from public.noesis_query_cache c
    where c.expires_at <= pg_catalog.now()
    order by c.expires_at
    limit least(greatest(coalesce(p_limit, 5000), 1), 50000)
    for update skip locked
  )
  delete from public.noesis_query_cache q
  using doomed d
  where q.cache_key = d.cache_key;
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

-- Aggregates whole UTC days older than (today_utc - p_keep_days) into noesis_query_log_daily
-- and deletes the raw rows, one statement per day (at most p_max_days oldest days per call).
-- Returns the number of raw rows rolled up. On a re-merge p50 is a count-weighted average
-- (approximate) and p95 keeps the larger value.
create or replace function public.noesis_rollup_query_log(
  p_keep_days integer default 7,
  p_max_days  integer default 3
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_keep   integer := greatest(coalesce(p_keep_days, 7), 1);
  v_max    integer := least(greatest(coalesce(p_max_days, 3), 1), 31);
  v_cutoff timestamptz;
  v_day    date;
  v_rows   integer;
  v_total  integer := 0;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('noesis_rollup_query_log', 0));

  v_cutoff := (((pg_catalog.now() at time zone 'utc')::date - v_keep)::timestamp) at time zone 'utc';

  for v_day in
    select distinct (l.created_at at time zone 'utc')::date as d
    from public.noesis_query_log l
    where l.created_at < v_cutoff
    order by d
    limit v_max
  loop
    with moved as (
      delete from public.noesis_query_log l
      where l.created_at >= (v_day::timestamp at time zone 'utc')
        and l.created_at <  ((v_day + 1)::timestamp at time zone 'utc')
      returning l.workspace_id, l.dataset_id, l.source, l.status, l.row_count, l.latency_ms
    ),
    agg as (
      select
        m.workspace_id,
        m.dataset_id,
        m.source,
        count(*)::integer                                         as query_count,
        (count(*) filter (where m.status = 'error'))::integer     as error_count,
        (count(*) filter (where m.status = 'timeout'))::integer   as timeout_count,
        (count(*) filter (where m.status = 'cache_hit'))::integer as cache_hits,
        coalesce(sum(m.row_count), 0)::bigint                     as row_count_sum,
        (percentile_cont(0.5)  within group (order by m.latency_ms))::integer as p50,
        (percentile_cont(0.95) within group (order by m.latency_ms))::integer as p95
      from moved m
      group by m.workspace_id, m.dataset_id, m.source
    ),
    ins as (
      insert into public.noesis_query_log_daily as dly (
        workspace_id, day, dataset_id, source, query_count, error_count, timeout_count,
        cache_hits, row_count_sum, latency_p50_ms, latency_p95_ms
      )
      select a.workspace_id, v_day, a.dataset_id, a.source, a.query_count, a.error_count,
             a.timeout_count, a.cache_hits, a.row_count_sum, a.p50, a.p95
      from agg a
      on conflict on constraint noesis_query_log_daily_key do update set
        latency_p50_ms = case
          when dly.latency_p50_ms is null then excluded.latency_p50_ms
          when excluded.latency_p50_ms is null then dly.latency_p50_ms
          else ((dly.latency_p50_ms::bigint * dly.query_count
                 + excluded.latency_p50_ms::bigint * excluded.query_count)
                / greatest(dly.query_count + excluded.query_count, 1))::integer
        end,
        latency_p95_ms = greatest(dly.latency_p95_ms, excluded.latency_p95_ms),
        query_count    = dly.query_count   + excluded.query_count,
        error_count    = dly.error_count   + excluded.error_count,
        timeout_count  = dly.timeout_count + excluded.timeout_count,
        cache_hits     = dly.cache_hits    + excluded.cache_hits,
        row_count_sum  = dly.row_count_sum + excluded.row_count_sum
      returning 1
    )
    select coalesce(sum(a.query_count), 0)::integer into v_rows from agg a;

    v_total := v_total + v_rows;
  end loop;

  return v_total;
end;
$$;

revoke execute on function public.noesis_purge_query_cache(integer) from public, anon, authenticated;
revoke execute on function public.noesis_rollup_query_log(integer, integer) from public, anon, authenticated;
grant execute on function public.noesis_purge_query_cache(integer) to service_role;
grant execute on function public.noesis_rollup_query_log(integer, integer) to service_role;

-- 9. Policies and privileges --------------------------------------------------
-- Writes now happen server-side only; the select policies from 20261201000000 stay.
drop policy if exists noesis_datasets_write   on public.noesis_datasets;
drop policy if exists noesis_dashboards_write on public.noesis_dashboards;
drop policy if exists noesis_charts_write     on public.noesis_charts;

revoke insert, update, delete on public.noesis_datasets   from authenticated, anon;
revoke insert, update, delete on public.noesis_dashboards from authenticated, anon;
revoke insert, update, delete on public.noesis_charts     from authenticated, anon;

revoke all on public.noesis_query_log_daily from anon, authenticated;
revoke all on sequence public.noesis_query_log_daily_id_seq from anon, authenticated;

-- Server-only tables: no client privileges at all (RLS stays on as the second layer).
revoke all on public.noesis_datasources, public.noesis_query_cache, public.noesis_query_log
  from anon, authenticated;

-- noesis_is_member is only meaningful for signed-in users (no anon policy uses it).
revoke execute on function public.noesis_is_member(uuid, public.noesis_member_role) from public, anon;
grant execute on function public.noesis_is_member(uuid, public.noesis_member_role) to authenticated, service_role;

-- Re-assert the 20261201000300 hardening on every touched table.
revoke truncate, references, trigger, maintain on public.noesis_datasources     from authenticated, anon;
revoke truncate, references, trigger, maintain on public.noesis_datasets        from authenticated, anon;
revoke truncate, references, trigger, maintain on public.noesis_dashboards      from authenticated, anon;
revoke truncate, references, trigger, maintain on public.noesis_charts          from authenticated, anon;
revoke truncate, references, trigger, maintain on public.noesis_query_cache     from authenticated, anon;
revoke truncate, references, trigger, maintain on public.noesis_query_log       from authenticated, anon;
revoke truncate, references, trigger, maintain on public.noesis_query_log_daily from authenticated, anon;
