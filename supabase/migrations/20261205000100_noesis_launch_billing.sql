-- Phase 5 (Launch): INR plans, Razorpay subscriptions, webhook idempotency ledger, and usage rollups.
-- Spec: docs/specs/launch.md.
-- Shared Supabase project: every object is prefixed `noesis_` and has RLS enabled.

-- 1. Constrain noesis_workspaces.plan to the five launched plan slugs.
alter table public.noesis_workspaces
  drop constraint if exists noesis_workspaces_plan_check,
  add constraint noesis_workspaces_plan_check
    check (plan in ('free', 'starter', 'growth', 'atlas', 'all'));

-- 2. Razorpay workspace subscriptions (members read; writes via service_role only).
create table if not exists public.noesis_subscriptions (
  id                        uuid primary key default gen_random_uuid(),
  workspace_id              uuid not null references public.noesis_workspaces (id) on delete cascade,
  provider                  text not null default 'razorpay' check (provider = 'razorpay'),
  razorpay_subscription_id  text not null unique,
  razorpay_plan_id          text not null,
  target_plan               text not null check (target_plan in ('starter', 'growth', 'atlas', 'all')),
  status                    text not null check (status in ('created', 'authenticated', 'active', 'pending', 'halted', 'cancelled', 'completed', 'expired')),
  current_start             timestamptz,
  current_end               timestamptz,
  cancelled_at              timestamptz,
  created_by                uuid references auth.users (id) on delete set null,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

create index if not exists noesis_subscriptions_ws_idx
  on public.noesis_subscriptions (workspace_id, created_at desc);

drop trigger if exists noesis_subscriptions_updated_at on public.noesis_subscriptions;
create trigger noesis_subscriptions_updated_at
  before update on public.noesis_subscriptions
  for each row execute function public.noesis_set_updated_at();

alter table public.noesis_subscriptions enable row level security;
revoke all on public.noesis_subscriptions from anon, authenticated;
revoke truncate, references, trigger, maintain on public.noesis_subscriptions from anon, authenticated;
grant select on public.noesis_subscriptions to authenticated;

drop policy if exists noesis_subscriptions_select on public.noesis_subscriptions;
create policy noesis_subscriptions_select on public.noesis_subscriptions
  for select to authenticated
  using (public.noesis_is_member(workspace_id, 'viewer'));

-- 3. Webhook idempotency ledger (server-only: RLS enabled, no client policies).
create table if not exists public.noesis_billing_events (
  event_id        text primary key,
  event_type      text not null,
  subscription_id text,
  payload_hash    text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  processed_at    timestamptz not null default now()
);

alter table public.noesis_billing_events enable row level security;
revoke all on public.noesis_billing_events from anon, authenticated;
revoke truncate, references, trigger, maintain on public.noesis_billing_events from anon, authenticated;

-- 4. Usage query indexes for monthly limits and analytics.
create index if not exists noesis_usage_events_ws_type_time_idx
  on public.noesis_usage_events (workspace_id, event_type, occurred_at desc);

create index if not exists noesis_usage_events_mav_idx
  on public.noesis_usage_events (workspace_id, occurred_at, (metadata ->> 'viewerHash'))
  where event_type = 'embed.viewer_seen';

-- 5. Monthly workspace usage summary (service_role only).
create or replace function public.noesis_usage_month_summary(
  p_workspace_id uuid,
  p_month_start  timestamptz
)
returns table (
  dashboards_count bigint,
  mav_count        bigint,
  queries_count    bigint,
  cache_hits       bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_start timestamptz := pg_catalog.date_trunc('month', p_month_start at time zone 'UTC') at time zone 'UTC';
  v_end   timestamptz := v_start + interval '1 month';
begin
  if p_workspace_id is null or p_month_start is null then
    raise exception 'invalid_arguments' using errcode = 'invalid_parameter_value';
  end if;

  return query
  select
    (select pg_catalog.count(*) from public.noesis_dashboards d where d.workspace_id = p_workspace_id),
    (select pg_catalog.count(distinct u.metadata ->> 'viewerHash')
       from public.noesis_usage_events u
      where u.workspace_id = p_workspace_id
        and u.event_type = 'embed.viewer_seen'
        and u.occurred_at >= v_start
        and u.occurred_at < v_end
        and (u.metadata ->> 'viewerHash') is not null),
    (select pg_catalog.count(*)
       from public.noesis_usage_events u
      where u.workspace_id = p_workspace_id
        and u.event_type = 'query.embed'
        and u.occurred_at >= v_start
        and u.occurred_at < v_end),
    (select pg_catalog.count(*)
       from public.noesis_usage_events u
      where u.workspace_id = p_workspace_id
        and u.event_type = 'query.embed'
        and u.occurred_at >= v_start
        and u.occurred_at < v_end
        and (u.metadata ->> 'cacheHit') = 'true');
end;
$$;

revoke execute on function public.noesis_usage_month_summary(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.noesis_usage_month_summary(uuid, timestamptz) to service_role;

-- 6. Fast check whether a viewer hash has already been counted in the current month.
create or replace function public.noesis_has_month_viewer(
  p_workspace_id uuid,
  p_month_start  timestamptz,
  p_viewer_hash  text
)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.noesis_usage_events u
    where u.workspace_id = p_workspace_id
      and u.event_type = 'embed.viewer_seen'
      and u.occurred_at >= (pg_catalog.date_trunc('month', p_month_start at time zone 'UTC') at time zone 'UTC')
      and u.occurred_at < ((pg_catalog.date_trunc('month', p_month_start at time zone 'UTC') at time zone 'UTC') + interval '1 month')
      and (u.metadata ->> 'viewerHash') = p_viewer_hash
  );
$$;

revoke execute on function public.noesis_has_month_viewer(uuid, timestamptz, text) from public, anon, authenticated;
grant execute on function public.noesis_has_month_viewer(uuid, timestamptz, text) to service_role;

-- 7. Idempotent Razorpay subscription webhook processor (service_role only).
create or replace function public.noesis_apply_razorpay_event(
  p_event_id        text,
  p_event_type      text,
  p_payload_hash    text,
  p_razorpay_sub_id text,
  p_status          text,
  p_current_start   timestamptz default null,
  p_current_end     timestamptz default null,
  p_cancelled_at    timestamptz default null
)
returns table (
  duplicate    boolean,
  applied      boolean,
  workspace_id uuid,
  new_plan     text
)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_ev_id       text;
  v_sub         public.noesis_subscriptions%rowtype;
  v_old_plan    text;
  v_next_plan   text;
begin
  if p_event_id is null or pg_catalog.btrim(p_event_id) = ''
     or p_event_type is null or pg_catalog.btrim(p_event_type) = ''
     or p_payload_hash is null or p_payload_hash !~ '^[0-9a-f]{64}$'
     or p_razorpay_sub_id is null or pg_catalog.btrim(p_razorpay_sub_id) = ''
     or p_status not in ('created', 'authenticated', 'active', 'pending', 'halted', 'cancelled', 'completed', 'expired') then
    raise exception 'invalid_arguments' using errcode = 'invalid_parameter_value';
  end if;

  insert into public.noesis_billing_events (event_id, event_type, subscription_id, payload_hash)
  values (p_event_id, p_event_type, p_razorpay_sub_id, p_payload_hash)
  on conflict (event_id) do nothing
  returning event_id into v_ev_id;

  if v_ev_id is null then
    return query select true, false, null::uuid, null::text;
    return;
  end if;

  select * into v_sub
  from public.noesis_subscriptions s
  where s.razorpay_subscription_id = p_razorpay_sub_id
  for update;

  if not found then
    return query select false, false, null::uuid, null::text;
    return;
  end if;

  update public.noesis_subscriptions s
  set status = p_status,
      current_start = coalesce(p_current_start, s.current_start),
      current_end = coalesce(p_current_end, s.current_end),
      cancelled_at = coalesce(p_cancelled_at, s.cancelled_at)
  where s.id = v_sub.id;

  select w.plan into v_old_plan
  from public.noesis_workspaces w
  where w.id = v_sub.workspace_id
  for update;

  v_next_plan := v_old_plan;
  if p_status in ('active', 'authenticated') then
    v_next_plan := v_sub.target_plan;
  elsif p_status in ('halted', 'completed', 'expired') then
    v_next_plan := 'free';
  elsif p_status = 'cancelled' and (coalesce(p_current_end, v_sub.current_end) is null or coalesce(p_current_end, v_sub.current_end) <= pg_catalog.now()) then
    v_next_plan := 'free';
  end if;

  if v_next_plan is distinct from v_old_plan then
    update public.noesis_workspaces w
    set plan = v_next_plan
    where w.id = v_sub.workspace_id;

    insert into public.noesis_audit_log (workspace_id, action, target_type, target_id, metadata)
    values (
      v_sub.workspace_id,
      'workspace.plan_change',
      'workspace',
      v_sub.workspace_id::text,
      pg_catalog.jsonb_build_object(
        'source', 'razorpay',
        'eventType', p_event_type,
        'fromPlan', v_old_plan,
        'toPlan', v_next_plan
      )
    );
  end if;

  return query select false, true, v_sub.workspace_id, v_next_plan;
end;
$$;

revoke execute on function public.noesis_apply_razorpay_event(text, text, text, text, text, timestamptz, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.noesis_apply_razorpay_event(text, text, text, text, text, timestamptz, timestamptz, timestamptz) to service_role;

