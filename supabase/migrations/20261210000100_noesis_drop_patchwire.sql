-- Drop every Patchwire object from the shared Supabase database.
--
-- Patchwire is a Noesis Lab project at the design stage. Its `noesis_patchwire_*` tables and functions were
-- applied to this database by a separate app as remote migrations 20261207000001..20261207000006, which were never
-- in this repo. This migration removes them.
--
-- THIS IS IRREVERSIBLE: all Patchwire rows (orgs, users, sessions, OTPs, repos, scans, fix runs, PRs, audit log...)
-- are deleted. Take a backup first if any of that data matters.
--
-- Run order (needs the database password; never from an agent):
--   1. supabase migration repair --status reverted 20261207000001 20261207000002 20261207000003 \
--        20261207000004 20261207000005 20261207000006
--   2. supabase db push
--
-- Safety: nothing here uses CASCADE. If any object outside Patchwire depends on a Patchwire table or function,
-- the statement fails and the whole migration rolls back, so no non-Patchwire object can be removed by accident.
-- Only objects named `noesis_patchwire_*` (and cron jobs / pgmq queues that are clearly Patchwire's) are touched.

-- 1. Scheduled jobs that call Patchwire functions (pg_cron), if pg_cron is installed.
do $$
declare
  j record;
begin
  if to_regclass('cron.job') is null then
    return;
  end if;
  for j in
    select jobid, jobname
    from cron.job
    where jobname ilike '%patchwire%'
       or command ilike '%noesis\_patchwire\_%'
  loop
    -- pg_cron commands are plain text, so Postgres records no dependency on Patchwire objects. Unschedule only
    -- jobs named as Patchwire's; any other job that mentions Patchwire aborts the migration for a human to check.
    if j.jobname is null or not (j.jobname ilike any (array['noesis\_patchwire%', 'noesis-patchwire%', 'patchwire%'])) then
      raise exception 'cron job % (%) references Patchwire but is not named as a Patchwire job; check it before dropping',
        j.jobid, coalesce(j.jobname, '<unnamed>');
    end if;
    perform cron.unschedule(j.jobid);
    raise notice 'unscheduled cron job % (%)', j.jobid, j.jobname;
  end loop;
end
$$;

-- 2. Patchwire message queues (pgmq), if pgmq is installed.
do $$
declare
  q record;
begin
  if to_regprocedure('pgmq.list_queues()') is null then
    return;
  end if;
  for q in
    select queue_name
    from pgmq.list_queues()
    where queue_name ilike any (array['noesis\_patchwire%', 'noesis-patchwire%', 'patchwire%'])
  loop
    perform pgmq.drop_queue(q.queue_name);
    raise notice 'dropped pgmq queue %', q.queue_name;
  end loop;
end
$$;

-- 3. Materialized views, views, then tables. One statement each, so foreign keys between Patchwire tables resolve without CASCADE.
--    Indexes, RLS policies, triggers and owned sequences on these tables are dropped with them.
do $$
declare
  v_list text;
begin
  select string_agg(format('%I.%I', n.nspname, c.relname), ', ')
    into v_list
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'm'
    and c.relname like 'noesis\_patchwire\_%';
  if v_list is not null then
    execute 'drop materialized view if exists ' || v_list;
  end if;

  select string_agg(format('%I.%I', n.nspname, c.relname), ', ')
    into v_list
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'v'
    and c.relname like 'noesis\_patchwire\_%';
  if v_list is not null then
    execute 'drop view if exists ' || v_list;
  end if;

  select string_agg(format('%I.%I', n.nspname, c.relname), ', ')
    into v_list
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and c.relname like 'noesis\_patchwire\_%';
  if v_list is not null then
    execute 'drop table if exists ' || v_list;
  end if;
end
$$;

-- 4. Functions (every overload), then leftover types and sequences.
do $$
declare
  v_list text;
begin
  select string_agg(p.oid::regprocedure::text, ', ')
    into v_list
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname like 'noesis\_patchwire\_%';
  if v_list is not null then
    execute 'drop routine if exists ' || v_list;
  end if;

  select string_agg(format('%I.%I', n.nspname, t.typname), ', ')
    into v_list
  from pg_catalog.pg_type t
  join pg_catalog.pg_namespace n on n.oid = t.typnamespace
  where n.nspname = 'public'
    and t.typname like 'noesis\_patchwire\_%'
    and t.typtype in ('e', 'c', 'd')
    and (t.typrelid = 0 or (select c.relkind from pg_catalog.pg_class c where c.oid = t.typrelid) = 'c');
  if v_list is not null then
    execute 'drop type if exists ' || v_list;
  end if;

  select string_agg(format('%I.%I', n.nspname, c.relname), ', ')
    into v_list
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'S'
    and c.relname like 'noesis\_patchwire\_%';
  if v_list is not null then
    execute 'drop sequence if exists ' || v_list;
  end if;
end
$$;

-- 5. Verify nothing named noesis_patchwire_* is left in public; otherwise roll everything back.
do $$
declare
  v_left text;
begin
  select string_agg(name, ', ')
    into v_left
  from (
    select c.relname::text as name
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname like 'noesis\_patchwire\_%'
    union all
    select p.proname::text
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'noesis\_patchwire\_%'
    union all
    select t.typname::text
    from pg_catalog.pg_type t
    join pg_catalog.pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname like 'noesis\_patchwire\_%'
  ) leftovers;
  if v_left is not null then
    raise exception 'Patchwire objects still present after drop: %', v_left;
  end if;
end
$$;
