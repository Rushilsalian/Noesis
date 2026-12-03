-- Phase 4 (Noesis Atlas): schema changes. Spec: docs/specs/atlas.md section 3.
-- Precondition (verified read-only on the dev project before writing): all five
-- noesis_atlas_* tables have 0 rows, so NOT NULL columns can be added without defaults.
-- All Atlas tables are server-only: RLS on, no policies, no client grants.

-- Safety guard: this migration adds NOT NULL columns without defaults and tightens checks, which
-- is only valid on empty Atlas tables. Abort rather than guess.
do $$
begin
  if exists (select 1 from public.noesis_atlas_projects)
     or exists (select 1 from public.noesis_atlas_sources)
     or exists (select 1 from public.noesis_atlas_micromarkets)
     or exists (select 1 from public.noesis_atlas_transactions)
     or exists (select 1 from public.noesis_atlas_ingest_runs) then
    raise exception 'atlas tables not empty';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- Sources
-- ---------------------------------------------------------------------------
alter table public.noesis_atlas_sources
  add column slug            text not null,
  add column status          text not null default 'blocked',
  add column terms_url       text,
  add column attribution     text not null,
  add column refresh_cadence text,
  add column approved_on     date,
  add column approval_note   text,
  add column paused_at       timestamptz;

alter table public.noesis_atlas_sources
  add constraint noesis_atlas_sources_slug_key unique (slug),
  add constraint noesis_atlas_sources_slug_format check (slug ~ '^[a-z0-9_]{2,32}$'),
  add constraint noesis_atlas_sources_status_check check (status in ('approved', 'blocked')),
  add constraint noesis_atlas_sources_cadence_check
    check (refresh_cadence is null or refresh_cadence in ('daily', 'quarterly', 'manual', 'none')),
  -- Status and licence change only through reviewed migrations (the user signs off).
  add constraint noesis_atlas_sources_approved_check
    check (
      status <> 'approved'
      or (char_length(licence) > 0 and licence !~* '^unverified' and terms_url is not null and approved_on is not null)
    );

-- ---------------------------------------------------------------------------
-- Micro-markets
-- ---------------------------------------------------------------------------
alter table public.noesis_atlas_micromarkets
  add column source_id        uuid not null references public.noesis_atlas_sources (id),
  add column district         text not null,
  add column boundary_version integer not null,
  add column geom_display     extensions.geometry (MultiPolygon, 4326) not null,
  add column label_point      extensions.geometry (Point, 4326) not null;

alter table public.noesis_atlas_micromarkets
  add constraint noesis_atlas_micromarkets_city_check check (city = 'MMR'),
  add constraint noesis_atlas_micromarkets_geom_valid check (extensions.st_isvalid(geom)),
  add constraint noesis_atlas_micromarkets_geom_display_valid check (extensions.st_isvalid(geom_display)),
  add constraint noesis_atlas_micromarkets_version_check check (boundary_version >= 1);

create index noesis_atlas_micromarkets_source_idx on public.noesis_atlas_micromarkets (source_id);

-- ---------------------------------------------------------------------------
-- Projects
-- promoter_type (Q7): the promoter name is stored only for non-individual promoters.
-- ---------------------------------------------------------------------------
alter table public.noesis_atlas_projects
  add column registration_date          date,
  add column completion_date_original   date,
  add column district                   text,
  add column taluka                     text,
  add column village                    text,
  add column locality                   text,
  add column pincode                    text,
  add column match_method               text not null default 'unmatched',
  add column content_hash               text not null,
  add column promoter_type              text not null default 'unknown';

alter table public.noesis_atlas_projects
  add constraint noesis_atlas_projects_pincode_check check (pincode is null or pincode ~ '^[0-9]{6}$'),
  add constraint noesis_atlas_projects_match_method_check
    check (match_method in ('point', 'locality', 'village', 'pincode', 'manual', 'unmatched', 'ambiguous')),
  add constraint noesis_atlas_projects_promoter_type_check
    check (promoter_type in ('individual', 'company', 'llp', 'partnership', 'trust', 'society', 'authority', 'other', 'unknown')),
  -- Q7: individual and unknown promoters never have a stored name.
  add constraint noesis_atlas_projects_developer_promoter_check
    check (developer is null or promoter_type not in ('individual', 'unknown')),
  add constraint noesis_atlas_projects_content_hash_check check (content_hash ~ '^[0-9a-f]{64}$');

-- possession_date = current (revised) proposed completion date.
create index noesis_atlas_projects_mm_reg_idx on public.noesis_atlas_projects (micromarket_id, registration_date);
create index noesis_atlas_projects_mm_due_idx on public.noesis_atlas_projects (micromarket_id, possession_date);
create index noesis_atlas_projects_unmatched_idx on public.noesis_atlas_projects (source_id)
  where micromarket_id is null;

-- ---------------------------------------------------------------------------
-- Locality aliases: several rows with the same key but different micro-markets
-- mean "ambiguous" by design.
-- ---------------------------------------------------------------------------
create table public.noesis_atlas_locality_aliases (
  id              uuid primary key default gen_random_uuid(),
  micromarket_id  uuid not null references public.noesis_atlas_micromarkets (id) on delete cascade,
  kind            text not null,
  district_norm   text not null,
  taluka_norm     text not null default '',
  name_norm       text not null,
  note            text,
  constraint noesis_atlas_locality_aliases_kind_check check (kind in ('locality', 'village', 'pincode')),
  constraint noesis_atlas_locality_aliases_norm_check check (district_norm <> '' and name_norm <> ''),
  constraint noesis_atlas_locality_aliases_key unique (kind, district_norm, taluka_norm, name_norm, micromarket_id)
);
alter table public.noesis_atlas_locality_aliases enable row level security;
create index noesis_atlas_locality_aliases_mm_idx on public.noesis_atlas_locality_aliases (micromarket_id);

-- ---------------------------------------------------------------------------
-- City-level House Price Index context (RBI). Raw published values only.
-- ---------------------------------------------------------------------------
create table public.noesis_atlas_city_hpi (
  id               uuid primary key default gen_random_uuid(),
  source_id        uuid not null references public.noesis_atlas_sources (id),
  city             text not null,
  quarter_start    date not null,
  index_value      numeric(10, 2) not null,
  base_period      text not null,
  published_label  text not null,
  constraint noesis_atlas_city_hpi_quarter_check
    check (extract(day from quarter_start) = 1 and extract(month from quarter_start) in (1, 4, 7, 10)),
  constraint noesis_atlas_city_hpi_value_check check (index_value > 0),
  constraint noesis_atlas_city_hpi_key unique (source_id, city, quarter_start)
);
alter table public.noesis_atlas_city_hpi enable row level security;

-- ---------------------------------------------------------------------------
-- Ingest runs
-- ---------------------------------------------------------------------------
alter table public.noesis_atlas_ingest_runs
  add column trigger        text not null,
  add column rows_seen      integer not null default 0,
  add column rows_inserted  integer not null default 0,
  add column rows_updated   integer not null default 0,
  add column rows_unchanged integer not null default 0,
  add column rows_rejected  integer not null default 0,
  add column rows_unmatched integer not null default 0,
  add column cursor         jsonb,
  add column error_code     text;

alter table public.noesis_atlas_ingest_runs drop constraint noesis_atlas_ingest_runs_status_check;
alter table public.noesis_atlas_ingest_runs
  add constraint noesis_atlas_ingest_runs_status_check
    check (status in ('running', 'ok', 'partial', 'blocked', 'error')),
  add constraint noesis_atlas_ingest_runs_trigger_check check (trigger in ('cron', 'backfill', 'manual')),
  -- Fixed text only, never response bodies.
  add constraint noesis_atlas_ingest_runs_error_length check (error is null or char_length(error) <= 200),
  add constraint noesis_atlas_ingest_runs_error_code_check check (error_code is null or error_code ~ '^[a-z0-9_]{1,40}$'),
  add constraint noesis_atlas_ingest_runs_counts_check
    check (rows_seen >= 0 and rows_inserted >= 0 and rows_updated >= 0
           and rows_unchanged >= 0 and rows_rejected >= 0 and rows_unmatched >= 0);

create unique index noesis_atlas_ingest_runs_one_running_idx
  on public.noesis_atlas_ingest_runs (source_id) where status = 'running';
create index noesis_atlas_ingest_runs_source_started_idx
  on public.noesis_atlas_ingest_runs (source_id, started_at desc);

-- ---------------------------------------------------------------------------
-- Approved-source guard (DB layer, second line behind the application guard).
-- Status only: a paused source is refused by noesis_atlas_ingest_begin, not here.
-- An UPDATE that keeps the row's source_id is allowed even when the source was later blocked, so
-- rows of a blocked source can be remediated (e.g. finishing a run, clearing data) but not moved.
-- ---------------------------------------------------------------------------
create or replace function public.noesis_atlas_require_approved_source()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
begin
  if tg_op = 'UPDATE' and new.source_id = old.source_id then
    return new;
  end if;

  select s.status into v_status
  from public.noesis_atlas_sources s
  where s.id = new.source_id;

  if v_status is distinct from 'approved' then
    raise exception 'source_not_approved' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.noesis_atlas_require_approved_source() from public, anon, authenticated;

create trigger noesis_atlas_projects_require_approved_source
  before insert or update on public.noesis_atlas_projects
  for each row execute function public.noesis_atlas_require_approved_source();
create trigger noesis_atlas_micromarkets_require_approved_source
  before insert or update on public.noesis_atlas_micromarkets
  for each row execute function public.noesis_atlas_require_approved_source();
create trigger noesis_atlas_city_hpi_require_approved_source
  before insert or update on public.noesis_atlas_city_hpi
  for each row execute function public.noesis_atlas_require_approved_source();
create trigger noesis_atlas_transactions_require_approved_source
  before insert or update on public.noesis_atlas_transactions
  for each row execute function public.noesis_atlas_require_approved_source();
create trigger noesis_atlas_ingest_runs_require_approved_source
  before insert or update on public.noesis_atlas_ingest_runs
  for each row execute function public.noesis_atlas_require_approved_source();

-- ---------------------------------------------------------------------------
-- Grants: server-only. Tables have RLS enabled and no policies; client roles get nothing.
-- ---------------------------------------------------------------------------
revoke all on public.noesis_atlas_sources          from anon, authenticated;
revoke all on public.noesis_atlas_micromarkets     from anon, authenticated;
revoke all on public.noesis_atlas_projects         from anon, authenticated;
revoke all on public.noesis_atlas_transactions     from anon, authenticated;
revoke all on public.noesis_atlas_ingest_runs      from anon, authenticated;
revoke all on public.noesis_atlas_locality_aliases from anon, authenticated;
revoke all on public.noesis_atlas_city_hpi         from anon, authenticated;

-- The service role may not change a source's status, licence or terms (those change only through
-- reviewed migrations run by the migration owner). Routes and scripts may only stamp the two
-- operational columns, which is all noesis_atlas_ingest_finish writes.
revoke insert, truncate, update, delete on public.noesis_atlas_sources from service_role;
grant update (last_ingested_at, paused_at) on public.noesis_atlas_sources to service_role;

-- Re-assert the extra privileges Supabase default privileges hand to client roles.
revoke truncate, references, trigger, maintain on public.noesis_atlas_sources          from anon, authenticated;
revoke truncate, references, trigger, maintain on public.noesis_atlas_micromarkets     from anon, authenticated;
revoke truncate, references, trigger, maintain on public.noesis_atlas_projects         from anon, authenticated;
revoke truncate, references, trigger, maintain on public.noesis_atlas_transactions     from anon, authenticated;
revoke truncate, references, trigger, maintain on public.noesis_atlas_ingest_runs      from anon, authenticated;
revoke truncate, references, trigger, maintain on public.noesis_atlas_locality_aliases from anon, authenticated;
revoke truncate, references, trigger, maintain on public.noesis_atlas_city_hpi         from anon, authenticated;

-- Supabase default privileges also give service_role TRIGGER/REFERENCES/MAINTAIN. A BEFORE UPDATE
-- trigger created by it could rewrite NEW.status or NEW.source_id and bypass the column grant
-- and the guard, so remove them.
revoke trigger, references, maintain on public.noesis_atlas_sources, public.noesis_atlas_micromarkets, public.noesis_atlas_projects, public.noesis_atlas_transactions, public.noesis_atlas_ingest_runs, public.noesis_atlas_locality_aliases, public.noesis_atlas_city_hpi from service_role;

-- Only a human (migration owner) may clear a pause: service_role can set paused_at, never clear it.
create or replace function public.noesis_atlas_sources_pause_guard()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.paused_at is not null and new.paused_at is null and current_user = 'service_role' then
    raise exception 'pause_clear_forbidden' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.noesis_atlas_sources_pause_guard() from public, anon, authenticated;

create trigger noesis_atlas_sources_pause_guard
  before update on public.noesis_atlas_sources
  for each row execute function public.noesis_atlas_sources_pause_guard();
