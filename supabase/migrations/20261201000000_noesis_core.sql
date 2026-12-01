-- Noesis core schema
-- Shared Supabase project: every object Noesis owns is prefixed `noesis_`.
-- Never create, alter or drop objects without the prefix in Noesis migrations.

create extension if not exists postgis with schema extensions;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
-- Role order matters: earlier = more privilege (used by noesis_is_member).
create type public.noesis_member_role as enum ('owner', 'admin', 'editor', 'viewer');
create type public.noesis_datasource_type as enum ('postgres', 'mysql', 'mssql');
create type public.noesis_datasource_status as enum ('pending', 'active', 'error', 'disabled');

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.noesis_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Workspaces and membership (users come from the shared auth.users)
-- ---------------------------------------------------------------------------
create table public.noesis_workspaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null unique,
  plan        text not null default 'free',
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.noesis_workspace_members (
  workspace_id uuid not null references public.noesis_workspaces (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         public.noesis_member_role not null default 'viewer',
  created_at   timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index noesis_workspace_members_user_idx on public.noesis_workspace_members (user_id);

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
      and m.user_id = auth.uid()
      and m.role <= min_role
  );
$$;

-- ---------------------------------------------------------------------------
-- API keys (server-to-server, used to mint embed tokens)
-- ---------------------------------------------------------------------------
create table public.noesis_api_keys (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.noesis_workspaces (id) on delete cascade,
  name          text not null,
  key_prefix    text not null unique,
  key_hash      text not null,
  last_used_at  timestamptz,
  revoked_at    timestamptz,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Noesis Embed: datasources, datasets, dashboards, charts
-- ---------------------------------------------------------------------------
create table public.noesis_datasources (
  id                  uuid primary key default gen_random_uuid(),
  workspace_id        uuid not null references public.noesis_workspaces (id) on delete cascade,
  name                text not null,
  type                public.noesis_datasource_type not null,
  status              public.noesis_datasource_status not null default 'pending',
  config              jsonb not null default '{}'::jsonb,  -- host, port, database, ssl (no secrets)
  secret_ciphertext   text not null,                       -- AES-256-GCM, key in Vercel env
  secret_key_version  integer not null default 1,
  last_tested_at      timestamptz,
  last_error          text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index noesis_datasources_workspace_idx on public.noesis_datasources (workspace_id);

create table public.noesis_datasets (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null references public.noesis_workspaces (id) on delete cascade,
  datasource_id    uuid not null references public.noesis_datasources (id) on delete restrict,
  name             text not null,
  source_kind      text not null check (source_kind in ('table', 'sql')),
  source_ref       text not null,          -- schema.table or a reviewed SELECT
  tenant_column    text,                   -- required before embedding
  dimensions       jsonb not null default '[]'::jsonb,
  measures         jsonb not null default '[]'::jsonb,
  default_filters  jsonb not null default '[]'::jsonb,
  version          integer not null default 1,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index noesis_datasets_workspace_idx on public.noesis_datasets (workspace_id);

create table public.noesis_dashboards (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.noesis_workspaces (id) on delete cascade,
  name          text not null,
  slug          text not null,
  layout        jsonb not null default '[]'::jsonb,
  filters       jsonb not null default '[]'::jsonb,
  status        text not null default 'draft' check (status in ('draft', 'published')),
  published_at  timestamptz,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (workspace_id, slug)
);

create table public.noesis_charts (
  id            uuid primary key default gen_random_uuid(),
  dashboard_id  uuid not null references public.noesis_dashboards (id) on delete cascade,
  dataset_id    uuid not null references public.noesis_datasets (id) on delete restrict,
  title         text not null,
  chart_type    text not null,
  query_spec    jsonb not null,            -- measures, dimensions, filters, sort, limit
  viz_options   jsonb not null default '{}'::jsonb,
  position      jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index noesis_charts_dashboard_idx on public.noesis_charts (dashboard_id);

-- ---------------------------------------------------------------------------
-- Query cache, logs, usage, audit (server-only)
-- ---------------------------------------------------------------------------
create table public.noesis_query_cache (
  cache_key     text primary key,
  workspace_id  uuid not null references public.noesis_workspaces (id) on delete cascade,
  dataset_id    uuid references public.noesis_datasets (id) on delete cascade,
  result        jsonb not null,
  row_count     integer not null,
  expires_at    timestamptz not null,
  created_at    timestamptz not null default now()
);
create index noesis_query_cache_expires_idx on public.noesis_query_cache (expires_at);

create table public.noesis_query_log (
  id                 bigint generated always as identity primary key,
  workspace_id       uuid not null references public.noesis_workspaces (id) on delete cascade,
  dataset_id         uuid,
  dashboard_id       uuid,
  chart_id           uuid,
  tenant_value_hash  text,
  source             text not null check (source in ('console', 'embed', 'api')),
  status             text not null check (status in ('ok', 'error', 'timeout', 'cache_hit')),
  row_count          integer,
  latency_ms         integer,
  error_code         text,
  created_at         timestamptz not null default now()
);
create index noesis_query_log_ws_time_idx on public.noesis_query_log (workspace_id, created_at desc);

create table public.noesis_usage_events (
  id            bigint generated always as identity primary key,
  workspace_id  uuid not null references public.noesis_workspaces (id) on delete cascade,
  event_type    text not null,
  quantity      integer not null default 1,
  metadata      jsonb not null default '{}'::jsonb,
  occurred_at   timestamptz not null default now()
);
create index noesis_usage_events_ws_time_idx on public.noesis_usage_events (workspace_id, occurred_at desc);

create table public.noesis_audit_log (
  id            bigint generated always as identity primary key,
  workspace_id  uuid references public.noesis_workspaces (id) on delete cascade,
  actor_id      uuid,
  action        text not null,
  target_type   text,
  target_id     text,
  metadata      jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Noesis Lineage: shared reports (JSON stored in bucket `noesis-lineage`)
-- ---------------------------------------------------------------------------
create table public.noesis_lineage_reports (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references auth.users (id) on delete cascade,
  workspace_id  uuid references public.noesis_workspaces (id) on delete set null,
  title         text not null,
  storage_path  text not null,
  visibility    text not null default 'private' check (visibility in ('private', 'unlisted', 'public')),
  share_slug    text unique,
  object_count  integer,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Noesis Atlas: real-estate market data (server-only reads)
-- ---------------------------------------------------------------------------
create table public.noesis_atlas_sources (
  id                uuid primary key default gen_random_uuid(),
  name              text not null unique,
  url               text,
  licence           text not null,         -- must be recorded before ingestion
  notes             text,
  last_ingested_at  timestamptz
);

create table public.noesis_atlas_micromarkets (
  id          uuid primary key default gen_random_uuid(),
  city        text not null,
  name        text not null,
  slug        text not null unique,
  geom        extensions.geometry (MultiPolygon, 4326) not null,
  created_at  timestamptz not null default now()
);
create index noesis_atlas_micromarkets_geom_idx on public.noesis_atlas_micromarkets using gist (geom);

create table public.noesis_atlas_projects (
  id                uuid primary key default gen_random_uuid(),
  source_id         uuid not null references public.noesis_atlas_sources (id),
  external_ref      text not null,         -- e.g. RERA registration number
  name              text not null,
  developer         text,
  city              text not null,
  micromarket_id    uuid references public.noesis_atlas_micromarkets (id),
  location          extensions.geometry (Point, 4326),
  status            text,
  total_units       integer,
  launch_date       date,
  possession_date   date,
  raw               jsonb not null default '{}'::jsonb,
  updated_at        timestamptz not null default now(),
  unique (source_id, external_ref)
);
create index noesis_atlas_projects_location_idx on public.noesis_atlas_projects using gist (location);
create index noesis_atlas_projects_mm_idx on public.noesis_atlas_projects (micromarket_id);

create table public.noesis_atlas_transactions (
  id               bigint generated always as identity primary key,
  source_id        uuid not null references public.noesis_atlas_sources (id),
  micromarket_id   uuid not null references public.noesis_atlas_micromarkets (id),
  txn_month        date not null,
  property_type    text not null,
  txn_count        integer not null,
  total_value_inr  numeric(18, 2),
  median_rate_psf  numeric(12, 2),
  created_at       timestamptz not null default now(),
  unique (source_id, micromarket_id, txn_month, property_type)
);

create table public.noesis_atlas_ingest_runs (
  id             uuid primary key default gen_random_uuid(),
  source_id      uuid not null references public.noesis_atlas_sources (id),
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  status         text not null default 'running' check (status in ('running', 'ok', 'error')),
  rows_upserted  integer,
  error          text
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create trigger noesis_workspaces_updated_at before update on public.noesis_workspaces
  for each row execute function public.noesis_set_updated_at();
create trigger noesis_datasources_updated_at before update on public.noesis_datasources
  for each row execute function public.noesis_set_updated_at();
create trigger noesis_datasets_updated_at before update on public.noesis_datasets
  for each row execute function public.noesis_set_updated_at();
create trigger noesis_dashboards_updated_at before update on public.noesis_dashboards
  for each row execute function public.noesis_set_updated_at();
create trigger noesis_charts_updated_at before update on public.noesis_charts
  for each row execute function public.noesis_set_updated_at();
create trigger noesis_atlas_projects_updated_at before update on public.noesis_atlas_projects
  for each row execute function public.noesis_set_updated_at();

-- ---------------------------------------------------------------------------
-- Row level security
-- Tables without policies are server-only (service role bypasses RLS).
-- ---------------------------------------------------------------------------
alter table public.noesis_workspaces          enable row level security;
alter table public.noesis_workspace_members   enable row level security;
alter table public.noesis_api_keys            enable row level security;
alter table public.noesis_datasources         enable row level security;
alter table public.noesis_datasets            enable row level security;
alter table public.noesis_dashboards          enable row level security;
alter table public.noesis_charts              enable row level security;
alter table public.noesis_query_cache         enable row level security;
alter table public.noesis_query_log           enable row level security;
alter table public.noesis_usage_events        enable row level security;
alter table public.noesis_audit_log           enable row level security;
alter table public.noesis_lineage_reports     enable row level security;
alter table public.noesis_atlas_sources       enable row level security;
alter table public.noesis_atlas_micromarkets  enable row level security;
alter table public.noesis_atlas_projects      enable row level security;
alter table public.noesis_atlas_transactions  enable row level security;
alter table public.noesis_atlas_ingest_runs   enable row level security;

-- Workspaces
create policy noesis_workspaces_select on public.noesis_workspaces
  for select to authenticated using (public.noesis_is_member(id));
create policy noesis_workspaces_update on public.noesis_workspaces
  for update to authenticated using (public.noesis_is_member(id, 'admin'))
  with check (public.noesis_is_member(id, 'admin'));

-- Members
create policy noesis_members_select on public.noesis_workspace_members
  for select to authenticated using (public.noesis_is_member(workspace_id));

-- Datasets
create policy noesis_datasets_select on public.noesis_datasets
  for select to authenticated using (public.noesis_is_member(workspace_id));
create policy noesis_datasets_write on public.noesis_datasets
  for all to authenticated using (public.noesis_is_member(workspace_id, 'editor'))
  with check (public.noesis_is_member(workspace_id, 'editor'));

-- Dashboards
create policy noesis_dashboards_select on public.noesis_dashboards
  for select to authenticated using (public.noesis_is_member(workspace_id));
create policy noesis_dashboards_write on public.noesis_dashboards
  for all to authenticated using (public.noesis_is_member(workspace_id, 'editor'))
  with check (public.noesis_is_member(workspace_id, 'editor'));

-- Charts (via parent dashboard)
create policy noesis_charts_select on public.noesis_charts
  for select to authenticated using (
    exists (
      select 1 from public.noesis_dashboards d
      where d.id = dashboard_id and public.noesis_is_member(d.workspace_id)
    )
  );
create policy noesis_charts_write on public.noesis_charts
  for all to authenticated using (
    exists (
      select 1 from public.noesis_dashboards d
      where d.id = dashboard_id and public.noesis_is_member(d.workspace_id, 'editor')
    )
  )
  with check (
    exists (
      select 1 from public.noesis_dashboards d
      where d.id = dashboard_id and public.noesis_is_member(d.workspace_id, 'editor')
    )
  );

-- Lineage reports
create policy noesis_lineage_owner_all on public.noesis_lineage_reports
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy noesis_lineage_public_select on public.noesis_lineage_reports
  for select to anon, authenticated using (visibility = 'public');

-- Defence in depth: anon gets nothing on Noesis tables except via the policy above.
do $$
declare
  t record;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public' and tablename like 'noesis\_%'
      and tablename <> 'noesis_lineage_reports'
  loop
    execute format('revoke all on public.%I from anon', t.tablename);
  end loop;
end;
$$;
