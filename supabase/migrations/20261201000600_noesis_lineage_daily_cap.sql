-- N2: add a 30-per-24h create cap to noesis_lineage_reserve_report (all else unchanged).
create or replace function public.noesis_lineage_reserve_report(
  p_owner         uuid,
  p_id            uuid,
  p_slug          text,
  p_title         text,
  p_visibility    text,
  p_size          bigint,
  p_sha256        text,
  p_object_count  int
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_total  integer;
  v_recent integer;
  v_daily  integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('noesis_lineage:' || p_owner::text, 0)
  );

  select count(*) into v_total
  from public.noesis_lineage_reports r
  where r.owner_id = p_owner;
  if v_total >= 50 then
    raise exception 'report_limit' using errcode = 'NL001';
  end if;

  select count(*) into v_recent
  from public.noesis_lineage_report_events e
  where e.owner_id = p_owner
    and e.kind = 'created'
    and e.created_at > pg_catalog.now() - interval '1 hour';
  if v_recent >= 10 then
    raise exception 'rate_limited' using errcode = 'NL002';
  end if;

  select count(*) into v_daily
  from public.noesis_lineage_report_events e
  where e.owner_id = p_owner
    and e.kind = 'created'
    and e.created_at > pg_catalog.now() - interval '24 hours';
  if v_daily >= 30 then
    raise exception 'rate_limited' using errcode = 'NL002';
  end if;

  insert into public.noesis_lineage_reports
    (id, owner_id, title, storage_path, visibility, share_slug, status,
     size_bytes, sha256, object_count)
  values
    (p_id, p_owner, p_title,
     'reports/' || p_owner::text || '/' || p_id::text || '.json',
     p_visibility, p_slug, 'pending', p_size, p_sha256, p_object_count);

  insert into public.noesis_lineage_report_events (owner_id, report_id, kind)
  values (p_owner, p_id, 'created');

  return p_id;
end;
$$;

revoke execute on function public.noesis_lineage_reserve_report(uuid, uuid, text, text, text, bigint, text, int)
  from public, anon, authenticated;
grant execute on function public.noesis_lineage_reserve_report(uuid, uuid, text, text, text, bigint, text, int)
  to service_role;
