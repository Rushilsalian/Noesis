-- Lineage sharing hardening (Phase 1 security review: M1, M2, L4, L5).

-- M1. Append-only create log so deleting reports cannot reset the hourly create cap.
-- Server-only: RLS on, no policies, no client grants. Cron prunes rows older than 7 days.
create table if not exists public.noesis_lineage_report_events (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users (id) on delete cascade,
  report_id   uuid not null,
  kind        text not null check (kind in ('created')),
  created_at  timestamptz not null default now()
);
create index if not exists noesis_lineage_report_events_owner_idx
  on public.noesis_lineage_report_events (owner_id, created_at desc);

alter table public.noesis_lineage_report_events enable row level security;
revoke all on public.noesis_lineage_report_events from anon, authenticated;

-- M2 + L4. Approval context and DB-backed per-IP rate limit for device codes.
-- ip_hash MUST be an HMAC-SHA256 (hex) keyed with a server-side secret, never a bare hash.
alter table public.noesis_cli_device_codes
  add column if not exists client_name    text,
  add column if not exists client_version text,
  add column if not exists user_agent     text,
  add column if not exists ip_country     text,
  add column if not exists ip_hash        text;

alter table public.noesis_cli_device_codes
  drop constraint if exists noesis_cli_device_codes_client_name_check,
  drop constraint if exists noesis_cli_device_codes_client_version_check,
  drop constraint if exists noesis_cli_device_codes_user_agent_check,
  drop constraint if exists noesis_cli_device_codes_ip_country_check,
  drop constraint if exists noesis_cli_device_codes_ip_hash_check;

alter table public.noesis_cli_device_codes
  add constraint noesis_cli_device_codes_client_name_check    check (length(client_name) <= 64),
  add constraint noesis_cli_device_codes_client_version_check check (length(client_version) <= 32),
  add constraint noesis_cli_device_codes_user_agent_check     check (length(user_agent) <= 256),
  add constraint noesis_cli_device_codes_ip_country_check     check (ip_country ~ '^[A-Z]{2}$'),
  add constraint noesis_cli_device_codes_ip_hash_check        check (ip_hash ~ '^[0-9a-f]{64}$');

create index if not exists noesis_cli_device_codes_ip_idx
  on public.noesis_cli_device_codes (ip_hash, created_at desc);

-- Add 'denied' to the status check. In 0400 the check was an unnamed inline column
-- check, so Postgres generated "noesis_cli_device_codes_status_check". To be safe, drop
-- any check constraint on this table that constrains "status" (looked up by catalog),
-- then add the named replacement.
do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_catalog.pg_constraint con
    where con.conrelid = 'public.noesis_cli_device_codes'::regclass
      and con.contype = 'c'
      and pg_catalog.pg_get_constraintdef(con.oid) ~ '^CHECK \(\(status = ANY'
  loop
    raise notice 'dropping constraint %', c.conname;
    execute format('alter table public.noesis_cli_device_codes drop constraint %I', c.conname);
  end loop;
end
$$;

alter table public.noesis_cli_device_codes
  add constraint noesis_cli_device_codes_status_check
    check (status in ('pending', 'approved', 'consumed', 'expired', 'denied'));

-- L5. Atomic reserve: serialise per owner, enforce caps, insert report + event.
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
