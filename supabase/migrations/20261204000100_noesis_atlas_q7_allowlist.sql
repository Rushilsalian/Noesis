-- Atlas follow-up: Q7 promoter-name allow-list (security H1) and atomic alias replacement.
-- Spec: docs/specs/atlas.md section 2 (Q7). Does not edit earlier migrations.

-- 1. Q7 allow-list: names are stored ONLY for organisational promoter types.
update public.noesis_atlas_projects
set developer = null
where developer is not null
  and promoter_type not in ('company', 'llp', 'partnership', 'trust', 'society', 'authority');

-- One ALTER so the check is never absent.
alter table public.noesis_atlas_projects
  drop constraint noesis_atlas_projects_developer_promoter_check,
  add constraint noesis_atlas_projects_developer_promoter_check
    check (developer is null or promoter_type in ('company', 'llp', 'partnership', 'trust', 'society', 'authority'));

-- Signature identical to the original (create or replace cannot rename parameters).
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
      v_dev := case when v_ptype in ('company', 'llp', 'partnership', 'trust', 'society', 'authority') then v_dev_in else null end;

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

revoke execute on function public.noesis_atlas_upsert_projects(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.noesis_atlas_upsert_projects(uuid, jsonb) to service_role;

-- 2. Atomic alias replacement for the OSM boundary loader.
create or replace function public.noesis_atlas_replace_aliases(p_run_id uuid, p_note text, p_rows jsonb)
returns table (deleted integer, inserted integer)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_source_id uuid;
  v_status    text;
  v_paused    timestamptz;
  v_version   integer;
  v_deleted   integer;
  v_inserted  integer;
begin
  if p_run_id is null or p_note is null or pg_catalog.btrim(p_note) = ''
     or pg_catalog.char_length(p_note) > 200
     or p_note !~ '^locality-aliases\.csv v[0-9]{1,6}$'
     or p_rows is null or pg_catalog.jsonb_typeof(p_rows) <> 'array'
     or pg_catalog.jsonb_array_length(p_rows) > 5000
     or pg_catalog.octet_length(p_rows::text) > 4000000 then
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

  select pg_catalog.max(m.boundary_version) into v_version
  from public.noesis_atlas_micromarkets m
  where m.source_id = v_source_id;
  if v_version is null then
    raise exception 'unknown_micromarket' using errcode = 'invalid_parameter_value';
  end if;

  -- Validate shape of every row before touching data.
  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(p_rows) as e(value)
    where pg_catalog.jsonb_typeof(e.value) <> 'object'
       or pg_catalog.jsonb_typeof(e.value -> 'kind') is distinct from 'string'
       or (e.value ->> 'kind') not in ('locality', 'village', 'pincode')
       or pg_catalog.jsonb_typeof(e.value -> 'district') is distinct from 'string'
       or pg_catalog.jsonb_typeof(e.value -> 'name') is distinct from 'string'
       or pg_catalog.jsonb_typeof(e.value -> 'slug') is distinct from 'string'
       or (e.value ? 'taluka' and pg_catalog.jsonb_typeof(e.value -> 'taluka') not in ('string', 'null'))
       or pg_catalog.char_length(e.value ->> 'district') > 100
       or pg_catalog.char_length(e.value ->> 'name') > 120
       or pg_catalog.char_length(coalesce(e.value ->> 'taluka', '')) > 120
       or coalesce(public.noesis_atlas_norm(e.value ->> 'district'), '') = ''
       or coalesce(public.noesis_atlas_norm(e.value ->> 'name'), '') = ''
  ) then
    raise exception 'invalid_rows' using errcode = 'invalid_parameter_value';
  end if;

  -- Every slug must resolve among the newest boundary version.
  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(p_rows) as e(value)
    where not exists (
      select 1 from public.noesis_atlas_micromarkets m
      where m.slug = e.value ->> 'slug'
        and m.source_id = v_source_id
        and m.boundary_version = v_version
    )
  ) then
    raise exception 'unknown_micromarket' using errcode = 'invalid_parameter_value';
  end if;

  -- Two statements (the function call is one transaction). Sibling data-modifying CTEs
  -- would run in an unspecified order, so an INSERT-first order could drop the whole set.
  delete from public.noesis_atlas_locality_aliases a
  where a.note = p_note;
  get diagnostics v_deleted = row_count;

  insert into public.noesis_atlas_locality_aliases
    (micromarket_id, kind, district_norm, taluka_norm, name_norm, note)
  select distinct
    m.id,
    e.value ->> 'kind',
    public.noesis_atlas_norm(e.value ->> 'district'),
    coalesce(public.noesis_atlas_norm(e.value ->> 'taluka'), ''),
    public.noesis_atlas_norm(e.value ->> 'name'),
    p_note
  from pg_catalog.jsonb_array_elements(p_rows) as e(value)
  join public.noesis_atlas_micromarkets m
    on m.slug = e.value ->> 'slug'
   and m.source_id = v_source_id
   and m.boundary_version = v_version
  on conflict do nothing;
  get diagnostics v_inserted = row_count;

  return query select v_deleted, v_inserted;
end;
$$;

revoke execute on function public.noesis_atlas_replace_aliases(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.noesis_atlas_replace_aliases(uuid, text, jsonb) to service_role;
