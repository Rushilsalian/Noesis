-- Phase 4 (Noesis Atlas): switch to 100% open-source data (OSM + data.gov.in), zero RERA dependency.
-- Spec: docs/specs/atlas.md (2026-12-04 amendment).
-- Rule 9: Every source has recorded, permitting terms; maharera is retired and blocked.

-- 1. Retire maharera, update osm for urban features + boundaries, and approve data_gov_in (GODL).
insert into public.noesis_atlas_sources
  (slug, name, url, licence, terms_url, attribution, refresh_cadence, status, approved_on, approval_note, notes)
values
  (
    'maharera',
    'MahaRERA (retired)',
    'https://maharera.maharashtra.gov.in',
    'Retired 2026-12-04: Atlas switched to 100% open-source data (OSM + data.gov.in).',
    'https://maharera.maharashtra.gov.in/copyright-policy',
    'MahaRERA: retired, no data used.',
    'none',
    'blocked',
    null,
    'Retired 2026-12-04: switched Atlas to 100% open-source data (OSM + data.gov.in), zero RERA dependency.',
    'Zero RERA dependency.'
  ),
  (
    'osm',
    'OpenStreetMap contributors (boundaries, urban features & basemap)',
    'https://www.openstreetmap.org',
    'ODbL 1.0; attribution "© OpenStreetMap contributors"; derived boundary and feature sets are share-alike.',
    'https://www.openstreetmap.org/copyright',
    '© OpenStreetMap contributors (ODbL). Micro-market boundaries and urban features: Noesis, derived from OSM, ODbL.',
    'daily',
    'approved',
    date '2026-12-03',
    'User decision 2026-12-03 (task 4.1) and 2026-12-04 (OSM urban features)',
    'Use: MMR micro-market boundaries, basemap (OpenFreeMap), and urban development/building/transit features.'
  ),
  (
    'data_gov_in',
    'Open Government Data Platform India (data.gov.in)',
    'https://data.gov.in',
    'Government Open Data License - India (GODL): worldwide, royalty-free, non-exclusive licence for commercial and non-commercial use with attribution.',
    'https://data.gov.in/government-open-data-license-india',
    'Source: Open Government Data (OGD) Platform India (data.gov.in), under Government Open Data License - India (GODL).',
    'quarterly',
    'approved',
    date '2026-12-04',
    'User decision 2026-12-04: switch Atlas to 100% open-source data (OSM + data.gov.in)',
    'Use: city-level Housing Price Index CSV and OGD urban/housing datasets under GODL.'
  )
on conflict (slug) do update set
  name            = excluded.name,
  url             = excluded.url,
  licence         = excluded.licence,
  terms_url       = excluded.terms_url,
  attribution     = excluded.attribution,
  refresh_cadence = excluded.refresh_cadence,
  status          = excluded.status,
  approved_on     = excluded.approved_on,
  approval_note   = excluded.approval_note,
  notes           = excluded.notes;

-- Remove any rows belonging to the retired maharera source.
delete from public.noesis_atlas_projects p
using public.noesis_atlas_sources s
where p.source_id = s.id
  and s.slug = 'maharera';

-- 2. Allow any approved HPI source (`data_gov_in` or `rbi_hpi`) matching the running run.
create or replace function public.noesis_atlas_upsert_hpi(p_run_id uuid, p_rows jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_source_id uuid;
  v_status    text;
  v_paused    timestamptz;
  v_slug      text;
  v_row       jsonb;
  v_city      text;
  v_qtr       date;
  v_value     text;
  v_base      text;
  v_label     text;
  v_count     integer := 0;
begin
  if p_run_id is null or p_rows is null or pg_catalog.jsonb_typeof(p_rows) <> 'array'
     or pg_catalog.jsonb_array_length(p_rows) not between 1 and 400
     or pg_catalog.octet_length(p_rows::text) > 4000000 then
    raise exception 'invalid_rows' using errcode = 'invalid_parameter_value';
  end if;

  select s.id, s.status, s.paused_at, s.slug
    into v_source_id, v_status, v_paused, v_slug
  from public.noesis_atlas_ingest_runs r
  join public.noesis_atlas_sources s on s.id = r.source_id
  where r.id = p_run_id
    and r.status = 'running';

  if v_source_id is null then
    raise exception 'run_not_running' using errcode = 'P0001';
  end if;
  if v_slug not in ('data_gov_in', 'rbi_hpi') then
    raise exception 'source_unknown' using errcode = 'P0001';
  end if;
  if v_status <> 'approved' then
    raise exception 'source_not_approved' using errcode = 'P0001';
  end if;
  if v_paused is not null then
    raise exception 'source_paused' using errcode = 'P0001';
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

revoke execute on function public.noesis_atlas_upsert_hpi(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.noesis_atlas_upsert_hpi(uuid, jsonb) to service_role;

