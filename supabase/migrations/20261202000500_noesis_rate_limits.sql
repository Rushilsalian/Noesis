-- Phase 3 (Embed SDK): durable fixed-window rate limiter in Postgres (spec Q1).
-- Spec: docs/specs/embed-sdk.md section 4. Server-only: RLS on, no policies.

create table if not exists public.noesis_rate_limits (
  bucket_key    text not null,
  window_start  timestamptz not null,
  hits          integer not null,
  constraint noesis_rate_limits_pkey primary key (bucket_key, window_start),
  constraint noesis_rate_limits_bucket_key_check check (bucket_key ~ '^[0-9a-f]{64}$'),
  constraint noesis_rate_limits_hits_check check (hits >= 1)
);
alter table public.noesis_rate_limits enable row level security;
create index if not exists noesis_rate_limits_window_idx on public.noesis_rate_limits (window_start);

revoke all on public.noesis_rate_limits from anon, authenticated;

-- Increments one counter per key in a single statement and reports whether every key is
-- within its limit. Keys are sha256 hex strings (bucket:id hashed by the caller). Hits are
-- counted even when denied. Rows are inserted in key order to avoid deadlocks between callers.
create or replace function public.noesis_rate_limit_hit(
  p_keys           text[],
  p_limits         integer[],
  p_window_seconds integer
)
returns table (allowed boolean, retry_after_s integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_now     timestamptz := pg_catalog.clock_timestamp();
  v_start   timestamptz;
  v_end     timestamptz;
  v_allowed boolean;
begin
  if p_keys is null or p_limits is null or p_window_seconds is null
     or pg_catalog.cardinality(p_keys) not between 1 and 4
     or pg_catalog.cardinality(p_keys) <> pg_catalog.cardinality(p_limits)
     or p_window_seconds not between 1 and 3600 then
    raise exception 'noesis_rate_limit_hit: invalid arguments' using errcode = 'invalid_parameter_value';
  end if;
  if exists (select 1 from pg_catalog.unnest(p_keys) as k(v) where k.v is null or k.v !~ '^[0-9a-f]{64}$')
     or exists (select 1 from pg_catalog.unnest(p_limits) as l(v) where l.v is null or l.v < 1)
     or (select pg_catalog.count(distinct k.v) from pg_catalog.unnest(p_keys) as k(v))
        <> pg_catalog.cardinality(p_keys) then
    raise exception 'noesis_rate_limit_hit: invalid arguments' using errcode = 'invalid_parameter_value';
  end if;

  v_start := pg_catalog.to_timestamp(
    pg_catalog.floor(extract(epoch from v_now) / p_window_seconds) * p_window_seconds
  );
  v_end := v_start + pg_catalog.make_interval(secs => p_window_seconds);

  with input as (
    select u.key, u.lim
    from rows from (pg_catalog.unnest(p_keys), pg_catalog.unnest(p_limits)) as u(key, lim)
  ),
  bumped as (
    insert into public.noesis_rate_limits as r (bucket_key, window_start, hits)
    select i.key, v_start, 1 from input i order by i.key
    on conflict (bucket_key, window_start) do update set hits = r.hits + 1
    returning r.bucket_key, r.hits
  )
  select pg_catalog.bool_and(b.hits <= i.lim) into v_allowed
  from bumped b
  join input i on i.key = b.bucket_key;

  return query select
    coalesce(v_allowed, false),
    greatest(1, pg_catalog.ceil(extract(epoch from (v_end - v_now)))::integer);
end;
$$;

-- Deletes windows older than 1 hour, in batches of p_limit rows (clamped 1..100000), running
-- at most p_max_batches batches (clamped 1..50) per call, and stops early when a batch comes
-- back short. Each batch uses FOR UPDATE SKIP LOCKED. Returns the total rows deleted.
-- Intended call pattern for the route workstream: the embed-housekeeping cron calls this with
-- the defaults (up to 200000 rows per call) and, if the returned count equals
-- p_limit * p_max_batches, calls it again (a small bounded number of times) in the same run.
create or replace function public.noesis_purge_rate_limits(
  p_limit       integer default 20000,
  p_max_batches integer default 10
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_batch   integer := least(greatest(coalesce(p_limit, 20000), 1), 100000);
  v_batches integer := least(greatest(coalesce(p_max_batches, 10), 1), 50);
  v_deleted integer;
  v_total   integer := 0;
begin
  for i in 1 .. v_batches loop
    with doomed as (
      select r.ctid as row_id
      from public.noesis_rate_limits r
      where r.window_start < pg_catalog.now() - interval '1 hour'
      order by r.window_start
      limit v_batch
      for update skip locked
    )
    delete from public.noesis_rate_limits q
    using doomed d
    where q.ctid = d.row_id;
    get diagnostics v_deleted = row_count;
    v_total := v_total + v_deleted;
    exit when v_deleted < v_batch;
  end loop;
  return v_total;
end;
$$;

revoke execute on function public.noesis_rate_limit_hit(text[], integer[], integer) from public, anon, authenticated;
revoke execute on function public.noesis_purge_rate_limits(integer, integer) from public, anon, authenticated;
grant execute on function public.noesis_rate_limit_hit(text[], integer[], integer) to service_role;
grant execute on function public.noesis_purge_rate_limits(integer, integer) to service_role;
