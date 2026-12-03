-- Phase 4 (Noesis Atlas): RPC functions. Spec: docs/specs/atlas.md section 3.
--
-- Every function is SECURITY INVOKER with `set search_path = ''` and fully qualified names
-- (PostGIS lives in schema `extensions`). EXECUTE is revoked from public/anon/authenticated and
-- granted to service_role only. Routes and scripts call these with the service client after
-- their own checks; SECURITY INVOKER functions called by service_role bypass RLS, which is
-- intended (the Atlas tables are server-only). Anon/authenticated cannot execute them and have
-- no table grants, so a direct call fails either way.
--
-- Month semantics for every p_from / p_to date: both are widened to whole calendar months
-- (from the first day of p_from's month through the last day of p_to's month). Ranges are limited
-- to 120 months. Empty or null p_statuses means "all statuses".

-- ---------------------------------------------------------------------------
-- Pure helpers
-- ---------------------------------------------------------------------------
-- Lower-case, ASCII-fold punctuation to single spaces, "(e)" -> "east", "(w)" -> "west".
-- Non-ASCII letters become separators (no unaccent extension). The only immutable function.
create or replace function public.noesis_atlas_norm(p_text text)
returns text
language sql
immutable
strict
parallel safe
security invoker
set search_path = ''
as $$
  select pg_catalog.btrim(
    pg_catalog.regexp_replace(
      pg_catalog.regexp_replace(
        pg_catalog.regexp_replace(pg_catalog.lower(p_text), '[(][[:space:]]*e[[:space:]]*[)]', ' east ', 'g'),
        '[(][[:space:]]*w[[:space:]]*[)]', ' west ', 'g'),
      '[^a-z0-9]+', ' ', 'g')
  );
$$;

-- Control characters become spaces, ends are trimmed, empty becomes null, over-long raises 22001.
create or replace function public.noesis_atlas_clean_text(p_text text, p_max integer)
returns text
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_text text;
begin
  if p_text is null then
    return null;
  end if;
  v_text := pg_catalog.btrim(pg_catalog.regexp_replace(p_text, '[[:cntrl:]]+', ' ', 'g'));
  if v_text = '' then
    return null;
  end if;
  if pg_catalog.char_length(v_text) > p_max then
    raise exception 'text_too_long' using errcode = '22001';
  end if;
  return v_text;
end;
$$;

-- Strict YYYY-MM-DD in 1990..2100 (rejects 'today', 'infinity', 2024-02-31). Null/blank -> null.
create or replace function public.noesis_atlas_parse_date(p_text text)
returns date
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_text text := pg_catalog.btrim(p_text);
  v_date date;
begin
  if v_text is null or v_text = '' then
    return null;
  end if;
  if v_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'invalid_date' using errcode = '22007';
  end if;
  begin
    v_date := v_text::date;  -- impossible dates raise class 22; re-raised below without echoing input
  exception when data_exception then
    raise exception 'invalid_date' using errcode = '22007';
  end;
  if v_date < date '1990-01-01' or v_date > date '2100-12-31' then
    raise exception 'invalid_date' using errcode = '22007';
  end if;
  return v_date;
end;
$$;

-- ---------------------------------------------------------------------------
-- Access: Atlas plans are defined only here (plan in ('atlas','all')).
-- ---------------------------------------------------------------------------
create or replace function public.noesis_atlas_access(p_workspace_id uuid, p_user_id uuid)
returns text
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_plan text;
begin
  if p_workspace_id is null or p_user_id is null then
    return 'not_member';
  end if;

  select w.plan into v_plan
  from public.noesis_workspaces w
  join public.noesis_workspace_members m on m.workspace_id = w.id
  where w.id = p_workspace_id
    and m.user_id = p_user_id;

  if not found then
    return 'not_member';
  end if;
  if v_plan in ('atlas', 'all') then
    return 'ok';
  end if;
  return 'no_plan';
end;
$$;

-- ---------------------------------------------------------------------------
-- Ingest runs
-- ---------------------------------------------------------------------------
-- Raises source_unknown / source_not_approved / source_paused / ingest_already_running.
-- Expires stale `running` rows (cron runs after 15 minutes, backfill/manual runs after 6 hours);
-- the partial unique index is the lock.
create or replace function public.noesis_atlas_ingest_begin(p_slug text, p_trigger text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_source_id uuid;
  v_status    text;
  v_paused    timestamptz;
  v_run_id    uuid;
begin
  if p_trigger is null or p_trigger not in ('cron', 'backfill', 'manual') then
    raise exception 'noesis_atlas_ingest_begin: invalid trigger' using errcode = 'invalid_parameter_value';
  end if;

  select s.id, s.status, s.paused_at into v_source_id, v_status, v_paused
  from public.noesis_atlas_sources s
  where s.slug = p_slug;

  if v_source_id is null then
    raise exception 'source_unknown' using errcode = 'P0001';
  end if;
  if v_status <> 'approved' then
    raise exception 'source_not_approved' using errcode = 'P0001';
  end if;
  if v_paused is not null then
    raise exception 'source_paused' using errcode = 'P0001';
  end if;

  update public.noesis_atlas_ingest_runs r
  set status = 'error',
      finished_at = pg_catalog.now(),
      error = 'stale run expired',
      error_code = 'stale'
  where r.source_id = v_source_id
    and r.status = 'running'
    and r.started_at < pg_catalog.now()
        - case when r.trigger = 'cron' then interval '15 minutes' else interval '6 hours' end;

  begin
    insert into public.noesis_atlas_ingest_runs (source_id, trigger, status)
    values (v_source_id, p_trigger, 'running')
    returning id into v_run_id;
  exception when unique_violation then
    raise exception 'ingest_already_running' using errcode = '55006';
  end;

  return v_run_id;
end;
$$;

-- Closes a running run. ok/partial stamp last_ingested_at; blocked pauses the source.
-- error_code is a short fixed code (^[a-z0-9_]{1,40}$), never response text. Counts are 0..10^7.
-- This function (security invoker) writes only last_ingested_at and paused_at on
-- noesis_atlas_sources, the two columns service_role may update.
create or replace function public.noesis_atlas_ingest_finish(
  p_run_id         uuid,
  p_status         text,
  p_rows_seen      integer,
  p_rows_inserted  integer,
  p_rows_updated   integer,
  p_rows_unchanged integer,
  p_rows_rejected  integer,
  p_rows_unmatched integer,
  p_cursor         jsonb,
  p_error_code     text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_source_id uuid;
begin
  if p_status is null or p_status not in ('ok', 'partial', 'blocked', 'error') then
    raise exception 'invalid_status' using errcode = 'invalid_parameter_value';
  end if;
  if p_error_code is not null and p_error_code !~ '^[a-z0-9_]{1,40}$' then
    raise exception 'invalid_error_code' using errcode = 'invalid_parameter_value';
  end if;
  if coalesce(p_rows_seen, 0) not between 0 and 10000000
     or coalesce(p_rows_inserted, 0) not between 0 and 10000000
     or coalesce(p_rows_updated, 0) not between 0 and 10000000
     or coalesce(p_rows_unchanged, 0) not between 0 and 10000000
     or coalesce(p_rows_rejected, 0) not between 0 and 10000000
     or coalesce(p_rows_unmatched, 0) not between 0 and 10000000 then
    raise exception 'invalid_counts' using errcode = 'invalid_parameter_value';
  end if;
  if p_cursor is not null and pg_catalog.octet_length(p_cursor::text) > 8192 then
    raise exception 'cursor_too_large' using errcode = 'invalid_parameter_value';
  end if;

  update public.noesis_atlas_ingest_runs r
  set status = p_status,
      finished_at = pg_catalog.now(),
      rows_seen = coalesce(p_rows_seen, 0),
      rows_inserted = coalesce(p_rows_inserted, 0),
      rows_updated = coalesce(p_rows_updated, 0),
      rows_unchanged = coalesce(p_rows_unchanged, 0),
      rows_rejected = coalesce(p_rows_rejected, 0),
      rows_unmatched = coalesce(p_rows_unmatched, 0),
      rows_upserted = coalesce(p_rows_inserted, 0) + coalesce(p_rows_updated, 0),
      cursor = p_cursor,
      error_code = p_error_code
  where r.id = p_run_id
    and r.status = 'running'
  returning r.source_id into v_source_id;

  if v_source_id is null then
    raise exception 'run_not_running' using errcode = 'P0001';
  end if;

  if p_status in ('ok', 'partial') then
    update public.noesis_atlas_sources s
    set last_ingested_at = pg_catalog.now()
    where s.id = v_source_id;
  elsif p_status = 'blocked' then
    update public.noesis_atlas_sources s
    set paused_at = pg_catalog.now()
    where s.id = v_source_id
      and s.paused_at is null;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Micro-market assignment
-- Tier order: point (st_contains, exactly one hit) -> locality -> village -> pincode alias
-- (district-scoped; a taluka-specific alias beats a generic one). First tier with any hit
-- decides: one distinct micro-market -> matched; several -> ambiguous (micromarket_id null);
-- no tier hits -> unmatched. `manual` rows are never overwritten. Rows are only updated when the
-- result changes, so updated_at stays stable.
-- p_project_ids null = every row of the source; p_only_unmatched restricts to rows without a
-- micro-market. Re-run after alias or boundary changes.
-- ---------------------------------------------------------------------------
create or replace function public.noesis_atlas_assign_micromarkets(
  p_source_id      uuid,
  p_only_unmatched boolean default true,
  p_project_ids    uuid[] default null
)
returns table (matched integer, unmatched integer, ambiguous integer)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_matched   integer;
  v_unmatched integer;
  v_ambiguous integer;
begin
  if p_source_id is null then
    raise exception 'noesis_atlas_assign_micromarkets: source required' using errcode = 'invalid_parameter_value';
  end if;

  with cand as (
    select p.id,
           p.location,
           public.noesis_atlas_norm(p.district) as d,
           coalesce(public.noesis_atlas_norm(p.taluka), '') as t,
           public.noesis_atlas_norm(p.locality) as l,
           public.noesis_atlas_norm(p.village) as v,
           p.pincode as pin
    from public.noesis_atlas_projects p
    where p.source_id = p_source_id
      and p.match_method <> 'manual'
      and (p_project_ids is null or p.id = any (p_project_ids))
      and (not coalesce(p_only_unmatched, true) or p.micromarket_id is null)
  ),
  pt as (
    select c.id, pg_catalog.array_agg(distinct m.id) as ids
    from cand c
    join public.noesis_atlas_micromarkets m on extensions.st_contains(m.geom, c.location)
    where c.location is not null
      -- only the current boundary version (superseded rows may overlap the new ones)
      and m.boundary_version = (select pg_catalog.max(m2.boundary_version) from public.noesis_atlas_micromarkets m2)
    group by c.id
  ),
  al as (
    select c.id, a.kind, a.micromarket_id,
           case when a.taluka_norm <> '' then 1 else 0 end as spec
    from cand c
    join public.noesis_atlas_locality_aliases a
      on a.district_norm = c.d
     -- only micro-markets of the current boundary version (older ones vanish from reads)
     and exists (
       select 1 from public.noesis_atlas_micromarkets am
       where am.id = a.micromarket_id
         and am.boundary_version = (select pg_catalog.max(m3.boundary_version) from public.noesis_atlas_micromarkets m3)
     )
     and (a.taluka_norm = '' or a.taluka_norm = c.t)
     and a.name_norm = case a.kind when 'locality' then c.l when 'village' then c.v else c.pin end
    where c.d <> ''
  ),
  alk as (
    select x.id, x.kind, pg_catalog.array_agg(distinct x.micromarket_id) as ids
    from (
      select al.id, al.kind, al.micromarket_id, al.spec,
             pg_catalog.max(al.spec) over (partition by al.id, al.kind) as mx
      from al
    ) x
    where x.spec = x.mx
    group by x.id, x.kind
  ),
  res as (
    select c.id,
           coalesce(pt.ids, lo.ids, vi.ids, pc.ids) as ids,
           case when pt.ids is not null then 'point'
                when lo.ids is not null then 'locality'
                when vi.ids is not null then 'village'
                when pc.ids is not null then 'pincode'
           end as method
    from cand c
    left join pt on pt.id = c.id
    left join alk lo on lo.id = c.id and lo.kind = 'locality'
    left join alk vi on vi.id = c.id and vi.kind = 'village'
    left join alk pc on pc.id = c.id and pc.kind = 'pincode'
  ),
  fin as (
    select r.id,
           r.ids,
           case when pg_catalog.cardinality(r.ids) = 1 then r.ids[1] end as new_mm,
           case when r.ids is null then 'unmatched'
                when pg_catalog.cardinality(r.ids) = 1 then r.method
                else 'ambiguous'
           end as new_method
    from res r
  ),
  upd as (
    update public.noesis_atlas_projects p
    set micromarket_id = f.new_mm,
        match_method = f.new_method
    from fin f
    where p.id = f.id
      and (p.micromarket_id is distinct from f.new_mm or p.match_method is distinct from f.new_method)
    returning p.id
  )
  select pg_catalog.count(*) filter (where pg_catalog.cardinality(f.ids) = 1),
         pg_catalog.count(*) filter (where f.ids is null),
         pg_catalog.count(*) filter (where pg_catalog.cardinality(f.ids) > 1)
  into v_matched, v_unmatched, v_ambiguous
  from fin f;

  return query select v_matched, v_unmatched, v_ambiguous;
end;
$$;

-- ---------------------------------------------------------------------------
-- Projects upsert (idempotent). p_rows: array of at most 500 objects. Only allow-listed keys are
-- read (unknown keys are ignored, never stored): external_ref, name, promoter_type, developer,
-- district, taluka, village, locality, pincode, status, total_units, registration_date,
-- completion_date_original, possession_date (current/revised proposed completion), lat, lon,
-- raw (object). A row that fails validation is counted as rejected and skipped. The whole
-- payload may not exceed 4,000,000 bytes of text.
-- Q7: developer is stored only when promoter_type is not individual/unknown (missing type is
-- treated as unknown). raw is rebuilt from an allow-list for ALL promoter types: only the keys
-- external_ref_original and status_raw, only as scalar strings of at most 200 characters; every
-- other key (and any nested value) is dropped, so no free-form data can be stored in raw.
-- content_hash is computed here (sha256 of the canonical validated row), not trusted from input.
-- Coordinates outside the MMR bounding box are ignored (location null), not rejected.
-- ---------------------------------------------------------------------------
create or replace function public.noesis_atlas_upsert_projects(p_run_id uuid, p_rows jsonb)
returns table (inserted integer, updated integer, unchanged integer, rejected integer, unmatched integer)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_source_id  uuid;
  v_row        jsonb;
  v_ok         boolean;
  v_ref        text;
  v_name       text;
  v_ptype      text;
  v_dev_in     text;
  v_dev        text;
  v_district   text;
  v_taluka     text;
  v_village    text;
  v_locality   text;
  v_pin        text;
  v_status     text;
  v_s          text;
  v_units      integer;
  v_reg        date;
  v_orig       date;
  v_poss       date;
  v_lat        numeric;
  v_lon        numeric;
  v_loc        extensions.geometry;
  v_raw        jsonb;
  v_hash       text;
  v_id         uuid;
  v_ins        boolean;
  v_touched    uuid[] := '{}';
  v_inserted   integer := 0;
  v_updated    integer := 0;
  v_unchanged  integer := 0;
  v_rejected   integer := 0;
  v_unmatched  integer := 0;
begin
  if p_rows is null or pg_catalog.jsonb_typeof(p_rows) <> 'array'
     or pg_catalog.jsonb_array_length(p_rows) > 500
     or pg_catalog.octet_length(p_rows::text) > 4000000 then
    raise exception 'invalid_rows' using errcode = 'invalid_parameter_value';
  end if;

  select r.source_id into v_source_id
  from public.noesis_atlas_ingest_runs r
  where r.id = p_run_id
    and r.status = 'running';
  if v_source_id is null then
    raise exception 'run_not_running' using errcode = 'P0001';
  end if;

  for v_row in select e.value from pg_catalog.jsonb_array_elements(p_rows) as e(value)
  loop
    v_ok := true;
    begin
      if pg_catalog.jsonb_typeof(v_row) <> 'object' then
        raise exception 'bad_row' using errcode = '22023';
      end if;
      -- Scalars only (raw is the one allowed object).
      if exists (
        select 1 from pg_catalog.jsonb_each(v_row) kv
        where kv.key <> 'raw' and pg_catalog.jsonb_typeof(kv.value) in ('object', 'array')
      ) then
        raise exception 'bad_row' using errcode = '22023';
      end if;

      v_ref := public.noesis_atlas_clean_text(v_row ->> 'external_ref', 64);
      if v_ref is null or pg_catalog.char_length(v_ref) < 3 then
        raise exception 'bad_ref' using errcode = '22023';
      end if;
      v_name := public.noesis_atlas_clean_text(v_row ->> 'name', 200);
      if v_name is null then
        raise exception 'bad_name' using errcode = '22023';
      end if;

      v_ptype := coalesce(public.noesis_atlas_clean_text(v_row ->> 'promoter_type', 20), 'unknown');
      if v_ptype not in ('individual', 'company', 'llp', 'partnership', 'trust', 'society', 'authority', 'other', 'unknown') then
        raise exception 'bad_promoter_type' using errcode = '22023';
      end if;
      v_dev_in := public.noesis_atlas_clean_text(v_row ->> 'developer', 200);
      v_dev := case when v_ptype in ('individual', 'unknown') then null else v_dev_in end;

      v_district := public.noesis_atlas_clean_text(v_row ->> 'district', 100);
      v_taluka   := public.noesis_atlas_clean_text(v_row ->> 'taluka', 120);
      v_village  := public.noesis_atlas_clean_text(v_row ->> 'village', 120);
      v_locality := public.noesis_atlas_clean_text(v_row ->> 'locality', 120);
      v_status   := public.noesis_atlas_clean_text(v_row ->> 'status', 40);

      v_pin := nullif(pg_catalog.btrim(v_row ->> 'pincode'), '');
      if v_pin is not null and v_pin !~ '^[0-9]{6}$' then
        raise exception 'bad_pincode' using errcode = '22023';
      end if;

      v_s := nullif(pg_catalog.btrim(v_row ->> 'total_units'), '');
      if v_s is null then
        v_units := null;
      elsif v_s ~ '^[0-9]{1,7}$' then
        v_units := v_s::integer;
      else
        raise exception 'bad_units' using errcode = '22023';
      end if;

      v_reg  := public.noesis_atlas_parse_date(v_row ->> 'registration_date');
      v_orig := public.noesis_atlas_parse_date(v_row ->> 'completion_date_original');
      v_poss := public.noesis_atlas_parse_date(v_row ->> 'possession_date');

      v_lat := null;
      v_lon := null;
      v_loc := null;
      if nullif(pg_catalog.btrim(v_row ->> 'lat'), '') is not null
         or nullif(pg_catalog.btrim(v_row ->> 'lon'), '') is not null then
        v_s := pg_catalog.btrim(coalesce(v_row ->> 'lat', ''));
        if v_s !~ '^-?[0-9]{1,3}([.][0-9]{1,10})?$' then
          raise exception 'bad_lat' using errcode = '22023';
        end if;
        v_lat := v_s::numeric;
        v_s := pg_catalog.btrim(coalesce(v_row ->> 'lon', ''));
        if v_s !~ '^-?[0-9]{1,3}([.][0-9]{1,10})?$' then
          raise exception 'bad_lon' using errcode = '22023';
        end if;
        v_lon := v_s::numeric;
        if v_lat not between -90 and 90 or v_lon not between -180 and 180 then
          raise exception 'bad_coordinates' using errcode = '22023';
        end if;
        -- Outside the MMR bounding box: ignore the coordinates (junk such as 0,0).
        if v_lon between 72.3 and 73.9 and v_lat between 17.9 and 20.3 then
          v_loc := extensions.st_setsrid(extensions.st_makepoint(v_lon::double precision, v_lat::double precision), 4326);
        end if;
      end if;

      -- raw is rebuilt from an allow-list for every promoter type (Q7): two scalar string keys
      -- of at most 200 characters; anything else (other keys, nested values) is dropped.
      v_raw := '{}'::jsonb;
      if pg_catalog.jsonb_typeof(v_row -> 'raw') = 'object' then
        if pg_catalog.jsonb_typeof(v_row -> 'raw' -> 'external_ref_original') = 'string' then
          v_s := public.noesis_atlas_clean_text(v_row -> 'raw' ->> 'external_ref_original', 200);
          if v_s is not null then
            v_raw := v_raw || pg_catalog.jsonb_build_object('external_ref_original', v_s);
          end if;
        end if;
        if pg_catalog.jsonb_typeof(v_row -> 'raw' -> 'status_raw') = 'string' then
          v_s := public.noesis_atlas_clean_text(v_row -> 'raw' ->> 'status_raw', 200);
          if v_s is not null then
            v_raw := v_raw || pg_catalog.jsonb_build_object('status_raw', v_s);
          end if;
        end if;
      end if;

      v_hash := pg_catalog.encode(
        pg_catalog.sha256(pg_catalog.convert_to(
          pg_catalog.jsonb_build_object(
            'external_ref', v_ref, 'name', v_name, 'promoter_type', v_ptype, 'developer', v_dev,
            'district', v_district, 'taluka', v_taluka, 'village', v_village, 'locality', v_locality,
            'pincode', v_pin, 'status', v_status, 'total_units', v_units,
            'registration_date', v_reg, 'completion_date_original', v_orig, 'possession_date', v_poss,
            'location', extensions.st_astext(v_loc), 'raw', v_raw
          )::text, 'UTF8')),
        'hex');
    exception when data_exception then
      v_ok := false;
    end;

    if not v_ok then
      v_rejected := v_rejected + 1;
      continue;
    end if;

    v_id := null;
    v_ins := false;
    insert into public.noesis_atlas_projects as p (
      source_id, external_ref, name, developer, promoter_type, city, location, status, total_units,
      registration_date, completion_date_original, possession_date,
      district, taluka, village, locality, pincode, raw, content_hash
    )
    values (
      v_source_id, v_ref, v_name, v_dev, v_ptype, 'MMR', v_loc, v_status, v_units,
      v_reg, v_orig, v_poss,
      v_district, v_taluka, v_village, v_locality, v_pin, v_raw, v_hash
    )
    on conflict (source_id, external_ref) do update set
      name = excluded.name,
      developer = excluded.developer,
      promoter_type = excluded.promoter_type,
      location = excluded.location,
      status = excluded.status,
      total_units = excluded.total_units,
      registration_date = excluded.registration_date,
      completion_date_original = excluded.completion_date_original,
      possession_date = excluded.possession_date,
      district = excluded.district,
      taluka = excluded.taluka,
      village = excluded.village,
      locality = excluded.locality,
      pincode = excluded.pincode,
      raw = excluded.raw,
      content_hash = excluded.content_hash
    where p.content_hash is distinct from excluded.content_hash
    returning p.id, (p.xmax = 0) into v_id, v_ins;

    if v_id is null then
      v_unchanged := v_unchanged + 1;
    elsif v_ins then
      v_inserted := v_inserted + 1;
      v_touched := v_touched || v_id;
    else
      v_updated := v_updated + 1;
      v_touched := v_touched || v_id;
    end if;
  end loop;

  if pg_catalog.cardinality(v_touched) > 0 then
    perform public.noesis_atlas_assign_micromarkets(v_source_id, false, v_touched);
    select pg_catalog.count(*)::integer into v_unmatched
    from public.noesis_atlas_projects p
    where p.id = any (v_touched)
      and p.micromarket_id is null;
  end if;

  return query select v_inserted, v_updated, v_unchanged, v_rejected, v_unmatched;
end;
$$;

-- ---------------------------------------------------------------------------
-- Boundaries: all-or-nothing (one transaction). Rejects, never repairs, invalid or non-polygon
-- input and overlapping micro-markets. p_features: array of GeoJSON Features (or a
-- FeatureCollection) with properties {slug, name, district} and a Polygon/MultiPolygon geometry.
-- Returns the number of micro-markets upserted. Version may not go backwards.
-- Usage: noesis_atlas_ingest_begin('osm', 'manual') -> this function -> noesis_atlas_ingest_finish.
-- The source is resolved inside the function by the fixed slug 'osm' (never trusted from the
-- caller); it must be approved and not paused, and p_run_id must be a running run of that source.
-- Limits: payload <= 4,000,000 bytes of text and <= 20000 vertices per feature (these bound the
-- cost; no statement_timeout is set here because a function-level SET would not affect the
-- statement already running).
-- Superseded versions: rows of an older boundary_version (slugs a newer file no longer lists) are
-- kept, because projects and aliases reference them. They are excluded from the overlap check and
-- from point assignment, shapes and summary, which only use the newest boundary_version.
-- ---------------------------------------------------------------------------
create or replace function public.noesis_atlas_upsert_micromarkets(
  p_run_id    uuid,
  p_version   integer,
  p_features  jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_source_id uuid;
  v_status  text;
  v_paused  timestamptz;
  v_arr     jsonb;
  v_feat    jsonb;
  v_slug    text;
  v_name    text;
  v_district text;
  v_seen    text[] := '{}';
  v_max     integer;
  v_geom    extensions.geometry;
  v_disp    extensions.geometry;
  v_count   integer := 0;
begin
  if p_run_id is null or p_version is null or p_version < 1
     or p_features is null or pg_catalog.octet_length(p_features::text) > 4000000 then
    raise exception 'invalid_arguments' using errcode = 'invalid_parameter_value';
  end if;

  select s.id, s.status, s.paused_at into v_source_id, v_status, v_paused
  from public.noesis_atlas_sources s
  where s.slug = 'osm';
  if v_source_id is null then
    raise exception 'source_unknown' using errcode = 'P0001';
  end if;
  if v_status <> 'approved' then
    raise exception 'source_not_approved' using errcode = 'P0001';
  end if;
  if v_paused is not null then
    raise exception 'source_paused' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.noesis_atlas_ingest_runs r
    where r.id = p_run_id and r.status = 'running' and r.source_id = v_source_id
  ) then
    raise exception 'run_not_running' using errcode = 'P0001';
  end if;

  v_arr := case pg_catalog.jsonb_typeof(p_features)
             when 'array' then p_features
             when 'object' then p_features -> 'features'
           end;
  if v_arr is null or pg_catalog.jsonb_typeof(v_arr) <> 'array'
     or pg_catalog.jsonb_array_length(v_arr) not between 1 and 200 then
    raise exception 'invalid_features' using errcode = 'invalid_parameter_value';
  end if;

  select pg_catalog.max(m.boundary_version) into v_max
  from public.noesis_atlas_micromarkets m
  where m.source_id = v_source_id;
  if v_max is not null and p_version < v_max then
    raise exception 'boundary_version_regression' using errcode = 'invalid_parameter_value';
  end if;

  for v_feat in select e.value from pg_catalog.jsonb_array_elements(v_arr) as e(value)
  loop
    v_slug := v_feat -> 'properties' ->> 'slug';
    if v_slug is null or v_slug !~ '^[a-z0-9-]{2,64}$' or v_slug = any (v_seen) then
      raise exception 'invalid_feature_slug' using errcode = 'invalid_parameter_value';
    end if;
    v_seen := v_seen || v_slug;
    v_name := public.noesis_atlas_clean_text(v_feat -> 'properties' ->> 'name', 80);
    v_district := public.noesis_atlas_clean_text(v_feat -> 'properties' ->> 'district', 60);
    if v_name is null or v_district is null then
      raise exception 'invalid_feature_properties' using errcode = 'invalid_parameter_value';
    end if;
    if pg_catalog.jsonb_typeof(v_feat -> 'geometry') is distinct from 'object' then
      raise exception 'invalid_feature_geometry' using errcode = 'invalid_parameter_value';
    end if;

    v_geom := extensions.st_force2d(
      extensions.st_setsrid(extensions.st_geomfromgeojson((v_feat -> 'geometry')::text), 4326)
    );
    if extensions.geometrytype(v_geom) not in ('POLYGON', 'MULTIPOLYGON') then
      raise exception 'geometry_not_polygon' using errcode = 'invalid_parameter_value';
    end if;
    v_geom := extensions.st_multi(v_geom);
    if extensions.st_npoints(v_geom) > 20000 then
      raise exception 'geometry_too_complex' using errcode = 'invalid_parameter_value';
    end if;
    if extensions.st_isempty(v_geom) or not extensions.st_isvalid(v_geom) or extensions.st_area(v_geom) <= 0 then
      raise exception 'geometry_invalid' using errcode = 'invalid_parameter_value';
    end if;
    -- Sanity: inside the MMR envelope (catches swapped lat/lon and wrong CRS).
    if not extensions.st_covers(extensions.st_makeenvelope(72.3, 17.9, 73.9, 20.3, 4326), v_geom) then
      raise exception 'geometry_out_of_bounds' using errcode = 'invalid_parameter_value';
    end if;

    v_disp := extensions.st_multi(
      extensions.st_collectionextract(extensions.st_simplifypreservetopology(v_geom, 0.0001), 3)
    );
    if v_disp is null or extensions.st_isempty(v_disp) or not extensions.st_isvalid(v_disp) then
      raise exception 'geometry_display_invalid' using errcode = 'invalid_parameter_value';
    end if;

    insert into public.noesis_atlas_micromarkets as m (
      source_id, city, name, slug, district, boundary_version, geom, geom_display, label_point
    )
    values (
      v_source_id, 'MMR', v_name, v_slug, v_district, p_version, v_geom, v_disp,
      extensions.st_pointonsurface(v_geom)
    )
    on conflict (slug) do update set
      source_id = excluded.source_id,
      name = excluded.name,
      district = excluded.district,
      boundary_version = excluded.boundary_version,
      geom = excluded.geom,
      geom_display = excluded.geom_display,
      label_point = excluded.label_point;
    v_count := v_count + 1;
  end loop;

  if exists (
    select 1
    from public.noesis_atlas_micromarkets a
    join public.noesis_atlas_micromarkets b
      on a.id < b.id and a.city = b.city and extensions.st_intersects(a.geom, b.geom)
    where a.boundary_version = p_version and b.boundary_version = p_version
      and extensions.st_area(extensions.st_intersection(a.geom, b.geom)) > 1e-8
  ) then
    raise exception 'boundaries_overlap' using errcode = 'invalid_parameter_value';
  end if;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- City HPI (RBI): all-or-nothing upsert of curated rows (raw published values).
-- Row: {city, quarter_start 'YYYY-MM-DD', index_value (max 2 decimals), base_period, published_label}.
-- Usage: noesis_atlas_ingest_begin('rbi_hpi', 'manual') -> this function -> noesis_atlas_ingest_finish.
-- The source is resolved inside the function by the fixed slug 'rbi_hpi' (never trusted from the
-- caller); it must be approved and not paused, and p_run_id must be a running run of that source.
-- 1..400 rows, payload <= 4,000,000 bytes of text.
-- ---------------------------------------------------------------------------
create or replace function public.noesis_atlas_upsert_hpi(p_run_id uuid, p_rows jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_source_id uuid;
  v_status text;
  v_paused timestamptz;
  v_row    jsonb;
  v_city   text;
  v_qtr    date;
  v_value  text;
  v_base   text;
  v_label  text;
  v_count  integer := 0;
begin
  if p_run_id is null or p_rows is null or pg_catalog.jsonb_typeof(p_rows) <> 'array'
     or pg_catalog.jsonb_array_length(p_rows) not between 1 and 400
     or pg_catalog.octet_length(p_rows::text) > 4000000 then
    raise exception 'invalid_rows' using errcode = 'invalid_parameter_value';
  end if;

  select s.id, s.status, s.paused_at into v_source_id, v_status, v_paused
  from public.noesis_atlas_sources s
  where s.slug = 'rbi_hpi';
  if v_source_id is null then
    raise exception 'source_unknown' using errcode = 'P0001';
  end if;
  if v_status <> 'approved' then
    raise exception 'source_not_approved' using errcode = 'P0001';
  end if;
  if v_paused is not null then
    raise exception 'source_paused' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.noesis_atlas_ingest_runs r
    where r.id = p_run_id and r.status = 'running' and r.source_id = v_source_id
  ) then
    raise exception 'run_not_running' using errcode = 'P0001';
  end if;

  for v_row in select e.value from pg_catalog.jsonb_array_elements(p_rows) as e(value)
  loop
    if pg_catalog.jsonb_typeof(v_row) <> 'object' then
      raise exception 'invalid_hpi_row' using errcode = 'invalid_parameter_value';
    end if;
    v_city  := public.noesis_atlas_clean_text(v_row ->> 'city', 60);
    v_qtr   := public.noesis_atlas_parse_date(v_row ->> 'quarter_start');
    v_value := pg_catalog.btrim(v_row ->> 'index_value');
    v_base  := public.noesis_atlas_clean_text(v_row ->> 'base_period', 60);
    v_label := public.noesis_atlas_clean_text(v_row ->> 'published_label', 60);
    if v_city is null or v_qtr is null or v_base is null or v_label is null
       or v_value is null or v_value !~ '^[0-9]{1,8}([.][0-9]{1,2})?$' then
      raise exception 'invalid_hpi_row' using errcode = 'invalid_parameter_value';
    end if;

    insert into public.noesis_atlas_city_hpi (source_id, city, quarter_start, index_value, base_period, published_label)
    values (v_source_id, v_city, v_qtr, v_value::numeric, v_base, v_label)
    on conflict (source_id, city, quarter_start) do update set
      index_value = excluded.index_value,
      base_period = excluded.base_period,
      published_label = excluded.published_label;
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reads
-- ---------------------------------------------------------------------------
-- FeatureCollection of simplified boundaries plus boundaryVersion (0 when there are none).
-- Reads in this section only include rows whose source is currently approved, and shapes/summary
-- only the newest boundary_version of the city.
create or replace function public.noesis_atlas_micromarket_shapes(p_city text default 'MMR')
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'type', 'FeatureCollection',
    'boundaryVersion', coalesce(pg_catalog.max(m.boundary_version), 0),
    'features', coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'type', 'Feature',
          'id', m.id,
          'geometry', extensions.st_asgeojson(m.geom_display, 5)::jsonb,
          'properties', pg_catalog.jsonb_build_object('id', m.id, 'slug', m.slug, 'name', m.name, 'district', m.district)
        )
        order by m.slug
      ),
      '[]'::jsonb
    )
  )
  from public.noesis_atlas_micromarkets m
  where m.city = p_city
    and m.boundary_version = (
      select pg_catalog.max(m2.boundary_version) from public.noesis_atlas_micromarkets m2 where m2.city = p_city
    )
    and exists (select 1 from public.noesis_atlas_sources s where s.id = m.source_id and s.status = 'approved');
$$;

-- One row per micro-market plus one city row (micromarket_id null) carrying unassigned counts:
-- unmatched_count (no match) and ambiguous_count (several matches); its projects_total is their sum.
-- Status filter applies to every measure; the month range applies to projects_registered,
-- units_launched / units_known_projects (by registration month) and completions_due (by
-- possession_date, the current proposed completion). units_launched sums total_units where known;
-- units_known_projects counts the projects behind that sum.
create or replace function public.noesis_atlas_micromarket_summary(
  p_city     text,
  p_from     date,
  p_to       date,
  p_statuses text[] default null
)
returns table (
  micromarket_id        uuid,
  projects_total        bigint,
  projects_registered   bigint,
  units_launched        bigint,
  units_known_projects  bigint,
  completions_due       bigint,
  unmatched_count       bigint,
  ambiguous_count       bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_from timestamp;
  v_to   timestamp;
  v_all  boolean := (p_statuses is null or pg_catalog.cardinality(p_statuses) = 0);
begin
  if p_city is null or p_from is null or p_to is null or p_from > p_to
     or ((extract(year from p_to) * 12 + extract(month from p_to))
         - (extract(year from p_from) * 12 + extract(month from p_from)) + 1) > 120 then
    raise exception 'noesis_atlas_micromarket_summary: invalid arguments' using errcode = 'invalid_parameter_value';
  end if;
  v_from := pg_catalog.date_trunc('month', p_from::timestamp);
  v_to   := pg_catalog.date_trunc('month', p_to::timestamp) + interval '1 month';

  return query
  select m.id,
         pg_catalog.count(p.id),
         pg_catalog.count(p.id) filter (where p.registration_date >= v_from and p.registration_date < v_to),
         coalesce(pg_catalog.sum(p.total_units) filter (where p.registration_date >= v_from and p.registration_date < v_to), 0)::bigint,
         pg_catalog.count(p.total_units) filter (where p.registration_date >= v_from and p.registration_date < v_to),
         pg_catalog.count(p.id) filter (where p.possession_date >= v_from and p.possession_date < v_to),
         0::bigint,
         0::bigint
  from public.noesis_atlas_micromarkets m
  left join public.noesis_atlas_projects p
    on p.micromarket_id = m.id
   and (v_all or p.status = any (p_statuses))
   and exists (select 1 from public.noesis_atlas_sources ps where ps.id = p.source_id and ps.status = 'approved')
  where m.city = p_city
    and m.boundary_version = (
      select pg_catalog.max(m2.boundary_version) from public.noesis_atlas_micromarkets m2 where m2.city = p_city
    )
    and exists (select 1 from public.noesis_atlas_sources s where s.id = m.source_id and s.status = 'approved')
  group by m.id
  union all
  select null::uuid,
         pg_catalog.count(*),
         0::bigint, 0::bigint, 0::bigint, 0::bigint,
         pg_catalog.count(*) filter (where p.match_method <> 'ambiguous'),
         pg_catalog.count(*) filter (where p.match_method = 'ambiguous')
  from public.noesis_atlas_projects p
  where p.city = p_city
    and p.micromarket_id is null
    and (v_all or p.status = any (p_statuses))
    and exists (select 1 from public.noesis_atlas_sources s where s.id = p.source_id and s.status = 'approved');
end;
$$;

-- Monthly series for 1..4 micro-markets over 1..120 months; empty months are filled with 0.
-- projects_registered / units_launched / units_known_projects are bucketed by registration month,
-- completions_due by the month of possession_date.
create or replace function public.noesis_atlas_trends(
  p_micromarket_ids uuid[],
  p_from            date,
  p_to              date,
  p_statuses        text[] default null
)
returns table (
  micromarket_id        uuid,
  month                 date,
  projects_registered   bigint,
  units_launched        bigint,
  units_known_projects  bigint,
  completions_due       bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_from timestamp;
  v_to   timestamp;
  v_all  boolean := (p_statuses is null or pg_catalog.cardinality(p_statuses) = 0);
begin
  if p_micromarket_ids is null
     or pg_catalog.cardinality(p_micromarket_ids) not between 1 and 4
     or pg_catalog.array_position(p_micromarket_ids, null::uuid) is not null
     or p_from is null or p_to is null or p_from > p_to
     or ((extract(year from p_to) * 12 + extract(month from p_to))
         - (extract(year from p_from) * 12 + extract(month from p_from)) + 1) > 120 then
    raise exception 'noesis_atlas_trends: invalid arguments' using errcode = 'invalid_parameter_value';
  end if;
  v_from := pg_catalog.date_trunc('month', p_from::timestamp);
  v_to   := pg_catalog.date_trunc('month', p_to::timestamp) + interval '1 month';

  return query
  with ids as (
    select distinct u.id from pg_catalog.unnest(p_micromarket_ids) as u(id)
  ),
  months as (
    select g.m::date as mon
    from pg_catalog.generate_series(v_from, v_to - interval '1 month', interval '1 month') as g(m)
  ),
  reg as (
    select p.micromarket_id as mm,
           pg_catalog.date_trunc('month', p.registration_date::timestamp)::date as mon,
           pg_catalog.count(*) as n,
           coalesce(pg_catalog.sum(p.total_units), 0) as units,
           pg_catalog.count(p.total_units) as known
    from public.noesis_atlas_projects p
    where p.micromarket_id = any (p_micromarket_ids)
      and p.registration_date >= v_from and p.registration_date < v_to
      and (v_all or p.status = any (p_statuses))
      and exists (select 1 from public.noesis_atlas_sources s where s.id = p.source_id and s.status = 'approved')
    group by 1, 2
  ),
  due as (
    select p.micromarket_id as mm,
           pg_catalog.date_trunc('month', p.possession_date::timestamp)::date as mon,
           pg_catalog.count(*) as n
    from public.noesis_atlas_projects p
    where p.micromarket_id = any (p_micromarket_ids)
      and p.possession_date >= v_from and p.possession_date < v_to
      and (v_all or p.status = any (p_statuses))
      and exists (select 1 from public.noesis_atlas_sources s where s.id = p.source_id and s.status = 'approved')
    group by 1, 2
  )
  select i.id,
         mo.mon,
         coalesce(r.n, 0)::bigint,
         coalesce(r.units, 0)::bigint,
         coalesce(r.known, 0)::bigint,
         coalesce(d.n, 0)::bigint
  from ids i
  cross join months mo
  left join reg r on r.mm = i.id and r.mon = mo.mon
  left join due d on d.mm = i.id and d.mon = mo.mon
  order by i.id, mo.mon;
end;
$$;

-- Keyset page of projects in one micro-market, ordered by registration_date desc (nulls last),
-- external_ref asc. p_after is the page_cursor of the last row seen ('YYYY-MM-DD|external_ref',
-- empty date part for a null registration_date). p_from / p_to (month-widened) are optional and,
-- when set, exclude rows without a registration date. p_limit is clamped to 1..100 (default 50).
-- promoter name (developer) is null for individual/unknown promoters by construction.
create or replace function public.noesis_atlas_projects_page(
  p_micromarket_id uuid,
  p_statuses       text[] default null,
  p_from           date default null,
  p_to             date default null,
  p_after          text default null,
  p_limit          integer default 50
)
returns table (
  external_ref              text,
  name                      text,
  promoter_type             text,
  developer                 text,
  status                    text,
  registration_date         date,
  completion_date_original  date,
  possession_date           date,
  district                  text,
  taluka                    text,
  village                   text,
  locality                  text,
  page_cursor               text
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_all       boolean := (p_statuses is null or pg_catalog.cardinality(p_statuses) = 0);
  v_lim       integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_from      date;
  v_to        date;
  v_has_after boolean := false;
  v_after_d   date;
  v_after_r   text;
  v_sep       integer;
begin
  if p_micromarket_id is null or (p_from is not null and p_to is not null and p_from > p_to) then
    raise exception 'noesis_atlas_projects_page: invalid arguments' using errcode = 'invalid_parameter_value';
  end if;
  if p_from is not null then
    v_from := pg_catalog.date_trunc('month', p_from::timestamp)::date;
  end if;
  if p_to is not null then
    v_to := (pg_catalog.date_trunc('month', p_to::timestamp) + interval '1 month')::date;
  end if;
  if p_after is not null then
    v_sep := pg_catalog.strpos(p_after, '|');
    if v_sep = 0 or pg_catalog.char_length(p_after) = v_sep or pg_catalog.char_length(p_after) > 100 then
      raise exception 'noesis_atlas_projects_page: invalid cursor' using errcode = 'invalid_parameter_value';
    end if;
    v_after_d := public.noesis_atlas_parse_date(pg_catalog.substr(p_after, 1, v_sep - 1));
    v_after_r := pg_catalog.substr(p_after, v_sep + 1);
    v_has_after := true;
  end if;

  return query
  select p.external_ref,
         p.name,
         p.promoter_type,
         p.developer,
         p.status,
         p.registration_date,
         p.completion_date_original,
         p.possession_date,
         p.district,
         p.taluka,
         p.village,
         p.locality,
         coalesce(pg_catalog.to_char(p.registration_date, 'YYYY-MM-DD'), '') || '|' || p.external_ref
  from public.noesis_atlas_projects p
  where p.micromarket_id = p_micromarket_id
    and exists (select 1 from public.noesis_atlas_sources s where s.id = p.source_id and s.status = 'approved')
    and (v_all or p.status = any (p_statuses))
    and (v_from is null or p.registration_date >= v_from)
    and (v_to is null or p.registration_date < v_to)
    and (
      not v_has_after
      or (v_after_d is not null
          and (p.registration_date < v_after_d
               or (p.registration_date = v_after_d and p.external_ref > v_after_r)
               or p.registration_date is null))
      or (v_after_d is null and p.registration_date is null and p.external_ref > v_after_r)
    )
  order by p.registration_date desc nulls last, p.external_ref asc
  limit v_lim;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges: service_role only.
-- ---------------------------------------------------------------------------
revoke execute on function public.noesis_atlas_norm(text) from public, anon, authenticated;
revoke execute on function public.noesis_atlas_clean_text(text, integer) from public, anon, authenticated;
revoke execute on function public.noesis_atlas_parse_date(text) from public, anon, authenticated;
revoke execute on function public.noesis_atlas_access(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.noesis_atlas_ingest_begin(text, text) from public, anon, authenticated;
revoke execute on function public.noesis_atlas_ingest_finish(uuid, text, integer, integer, integer, integer, integer, integer, jsonb, text) from public, anon, authenticated;
revoke execute on function public.noesis_atlas_assign_micromarkets(uuid, boolean, uuid[]) from public, anon, authenticated;
revoke execute on function public.noesis_atlas_upsert_projects(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.noesis_atlas_upsert_micromarkets(uuid, integer, jsonb) from public, anon, authenticated;
revoke execute on function public.noesis_atlas_upsert_hpi(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.noesis_atlas_micromarket_shapes(text) from public, anon, authenticated;
revoke execute on function public.noesis_atlas_micromarket_summary(text, date, date, text[]) from public, anon, authenticated;
revoke execute on function public.noesis_atlas_trends(uuid[], date, date, text[]) from public, anon, authenticated;
revoke execute on function public.noesis_atlas_projects_page(uuid, text[], date, date, text, integer) from public, anon, authenticated;

grant execute on function public.noesis_atlas_norm(text) to service_role;
grant execute on function public.noesis_atlas_clean_text(text, integer) to service_role;
grant execute on function public.noesis_atlas_parse_date(text) to service_role;
grant execute on function public.noesis_atlas_access(uuid, uuid) to service_role;
grant execute on function public.noesis_atlas_ingest_begin(text, text) to service_role;
grant execute on function public.noesis_atlas_ingest_finish(uuid, text, integer, integer, integer, integer, integer, integer, jsonb, text) to service_role;
grant execute on function public.noesis_atlas_assign_micromarkets(uuid, boolean, uuid[]) to service_role;
grant execute on function public.noesis_atlas_upsert_projects(uuid, jsonb) to service_role;
grant execute on function public.noesis_atlas_upsert_micromarkets(uuid, integer, jsonb) to service_role;
grant execute on function public.noesis_atlas_upsert_hpi(uuid, jsonb) to service_role;
grant execute on function public.noesis_atlas_micromarket_shapes(text) to service_role;
grant execute on function public.noesis_atlas_micromarket_summary(text, date, date, text[]) to service_role;
grant execute on function public.noesis_atlas_trends(uuid[], date, date, text[]) to service_role;
grant execute on function public.noesis_atlas_projects_page(uuid, text[], date, date, text, integer) to service_role;
