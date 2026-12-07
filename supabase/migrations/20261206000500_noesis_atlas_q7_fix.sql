-- Phase 6.6 hotfix: restore strict Q7 promoter allowlist on noesis_atlas_upsert_projects
-- (keeps developer non-null only for company, llp, partnership, trust, society, authority).

create or replace function public.noesis_atlas_upsert_projects(
  p_run_id uuid,
  p_rows   jsonb,
  p_city   text default 'MMR'
)
returns table (inserted integer, updated integer, unchanged integer, rejected integer, unmatched integer)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_source_id  uuid;
  v_city       text := coalesce(nullif(pg_catalog.btrim(p_city), ''), 'MMR');
  v_min_lon    numeric;
  v_max_lon    numeric;
  v_min_lat    numeric;
  v_max_lat    numeric;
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
  if v_city not in ('MMR', 'BLR') then
    raise exception 'invalid_city' using errcode = 'invalid_parameter_value';
  end if;
  if v_city = 'BLR' then
    v_min_lon := 77.2; v_max_lon := 78.1; v_min_lat := 12.5; v_max_lat := 13.5;
  else
    v_min_lon := 72.3; v_max_lon := 73.9; v_min_lat := 17.9; v_max_lat := 20.3;
  end if;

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
        if v_lon between v_min_lon and v_max_lon and v_lat between v_min_lat and v_max_lat then
          v_loc := extensions.st_setsrid(extensions.st_makepoint(v_lon::double precision, v_lat::double precision), 4326);
        end if;
      end if;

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
            'city', v_city, 'external_ref', v_ref, 'name', v_name, 'promoter_type', v_ptype, 'developer', v_dev,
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
      v_source_id, v_ref, v_name, v_dev, v_ptype, v_city, v_loc, v_status, v_units,
      v_reg, v_orig, v_poss,
      v_district, v_taluka, v_village, v_locality, v_pin, v_raw, v_hash
    )
    on conflict (source_id, external_ref) do update set
      city = excluded.city,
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

revoke execute on function public.noesis_atlas_upsert_projects(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.noesis_atlas_upsert_projects(uuid, jsonb, text) to service_role;

