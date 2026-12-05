-- Phase 6.6 (Noesis Atlas): Multi-city support & Bengaluru (BLR).
-- Spec: docs/specs/atlas-bengaluru.md

alter table public.noesis_atlas_micromarkets
  drop constraint if exists noesis_atlas_micromarkets_city_check;

alter table public.noesis_atlas_micromarkets
  add constraint noesis_atlas_micromarkets_city_check check (city in ('MMR', 'BLR'));

-- Update boundary assignment so latest boundary_version is resolved per city and point-in-polygon matches city.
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
           p.city,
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
    join public.noesis_atlas_micromarkets m
      on m.city = c.city
     and extensions.st_contains(m.geom, c.location)
    where c.location is not null
      and m.boundary_version = (
        select pg_catalog.max(m2.boundary_version)
        from public.noesis_atlas_micromarkets m2
        where m2.city = m.city
      )
    group by c.id
  ),
  al as (
    select c.id, a.kind, a.micromarket_id,
           case when a.taluka_norm <> '' then 1 else 0 end as spec
    from cand c
    join public.noesis_atlas_locality_aliases a
      on a.district_norm = c.d
     and exists (
       select 1 from public.noesis_atlas_micromarkets am
       where am.id = a.micromarket_id
         and am.city = c.city
         and am.boundary_version = (
           select pg_catalog.max(m3.boundary_version)
           from public.noesis_atlas_micromarkets m3
           where m3.city = am.city
         )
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

drop function if exists public.noesis_atlas_upsert_projects(uuid, jsonb);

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

drop function if exists public.noesis_atlas_upsert_micromarkets(uuid, integer, jsonb);

create or replace function public.noesis_atlas_upsert_micromarkets(
  p_run_id    uuid,
  p_version   integer,
  p_features  jsonb,
  p_city      text default 'MMR'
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
  v_city    text := coalesce(nullif(pg_catalog.btrim(p_city), ''), 'MMR');
  v_min_lon double precision;
  v_max_lon double precision;
  v_min_lat double precision;
  v_max_lat double precision;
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
  if v_city not in ('MMR', 'BLR') then
    raise exception 'invalid_city' using errcode = 'invalid_parameter_value';
  end if;
  if v_city = 'BLR' then
    v_min_lon := 77.2; v_max_lon := 78.1; v_min_lat := 12.5; v_max_lat := 13.5;
  else
    v_min_lon := 72.3; v_max_lon := 73.9; v_min_lat := 17.9; v_max_lat := 20.3;
  end if;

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
  where m.source_id = v_source_id
    and m.city = v_city;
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
    if not extensions.st_covers(extensions.st_makeenvelope(v_min_lon, v_min_lat, v_max_lon, v_max_lat, 4326), v_geom) then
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
      v_source_id, v_city, v_name, v_slug, v_district, p_version, v_geom, v_disp,
      extensions.st_pointonsurface(v_geom)
    )
    on conflict (slug) do update set
      source_id = excluded.source_id,
      city = excluded.city,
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
      and a.city = v_city
      and extensions.st_area(extensions.st_intersection(a.geom, b.geom)) > 1e-8
  ) then
    raise exception 'boundaries_overlap' using errcode = 'invalid_parameter_value';
  end if;

  return v_count;
end;
$$;

revoke execute on function public.noesis_atlas_upsert_micromarkets(uuid, integer, jsonb, text) from public, anon, authenticated;
grant execute on function public.noesis_atlas_upsert_micromarkets(uuid, integer, jsonb, text) to service_role;

-- Update alias loader to accept per-city note prefix and resolve boundary version per city.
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
  v_deleted   integer;
  v_inserted  integer;
begin
  if p_run_id is null or p_note is null or pg_catalog.btrim(p_note) = ''
     or pg_catalog.char_length(p_note) > 200
     or p_note !~ '^(?:blr-)?locality-aliases\.csv v[0-9]{1,6}$'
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

  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(p_rows) as e(value)
    where not exists (
      select 1 from public.noesis_atlas_micromarkets m
      where m.slug = e.value ->> 'slug'
        and m.source_id = v_source_id
        and m.boundary_version = (
          select pg_catalog.max(m2.boundary_version)
          from public.noesis_atlas_micromarkets m2
          where m2.source_id = v_source_id
            and m2.city = m.city
        )
    )
  ) then
    raise exception 'unknown_micromarket' using errcode = 'invalid_parameter_value';
  end if;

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
   and m.boundary_version = (
     select pg_catalog.max(m2.boundary_version)
     from public.noesis_atlas_micromarkets m2
     where m2.source_id = v_source_id
       and m2.city = m.city
   )
  on conflict do nothing;
  get diagnostics v_inserted = row_count;

  return query select v_deleted, v_inserted;
end;
$$;

revoke execute on function public.noesis_atlas_replace_aliases(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.noesis_atlas_replace_aliases(uuid, text, jsonb) to service_role;
