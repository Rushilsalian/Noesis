-- Phase 5.2: UPI manual payment requests, subscriptions, admin action tokens, and proof bucket.
-- Spec: docs/specs/custom-auth-upi.md

-- 1. Payment requests --------------------------------------------------------
create table if not exists public.noesis_payment_requests (
  id              uuid primary key default gen_random_uuid(),
  reference       text unique not null,
  workspace_id    uuid not null references public.noesis_workspaces (id) on delete cascade,
  user_id         uuid not null references public.noesis_users (id) on delete cascade,
  product_slug    text not null check (product_slug ~ '^[a-z0-9-]+$'),
  plan            text not null check (pg_catalog.char_length(pg_catalog.btrim(plan)) between 1 and 64),
  period_months   integer not null default 1 check (period_months >= 1 and period_months <= 12),
  amount_inr      numeric(12, 2) not null check (amount_inr > 0),
  status          text not null default 'pending'
                    check (status in ('pending', 'submitted', 'approved', 'rejected', 'expired', 'cancelled')),
  utr             text,
  proof_path      text,
  submitted_at    timestamptz,
  decided_at      timestamptz,
  decided_by      uuid references public.noesis_users (id) on delete set null,
  decision_reason text,
  expires_at      timestamptz not null,
  created_at      timestamptz not null default now()
);

create index if not exists noesis_payment_requests_ws_idx
  on public.noesis_payment_requests (workspace_id, created_at desc);

create index if not exists noesis_payment_requests_status_exp_idx
  on public.noesis_payment_requests (status, expires_at);

create unique index if not exists noesis_payment_requests_utr_unique_idx
  on public.noesis_payment_requests (utr)
  where status in ('submitted', 'approved') and utr is not null;

alter table public.noesis_payment_requests enable row level security;
revoke all on public.noesis_payment_requests from anon, authenticated, noesis_app;
grant select on public.noesis_payment_requests to noesis_app;

drop policy if exists noesis_payment_requests_select on public.noesis_payment_requests;
create policy noesis_payment_requests_select on public.noesis_payment_requests
  for select to noesis_app
  using (public.noesis_is_member(workspace_id, 'viewer'));

-- 2. Upgrade noesis_subscriptions (preserve legacy Razorpay columns read-only)
alter table public.noesis_subscriptions
  alter column razorpay_subscription_id drop not null,
  alter column razorpay_plan_id drop not null,
  alter column target_plan drop not null;

alter table public.noesis_subscriptions
  add column if not exists product_slug            text not null default 'embed',
  add column if not exists plan                    text not null default 'free',
  add column if not exists current_period_start    timestamptz,
  add column if not exists current_period_end      timestamptz,
  add column if not exists source                  text not null default 'upi_manual',
  add column if not exists last_payment_request_id uuid references public.noesis_payment_requests (id) on delete set null;

alter table public.noesis_subscriptions
  drop constraint if exists noesis_subscriptions_source_check,
  add constraint noesis_subscriptions_source_check
    check (source in ('upi_manual', 'razorpay_legacy'));

alter table public.noesis_subscriptions
  drop constraint if exists noesis_subscriptions_status_check,
  add constraint noesis_subscriptions_status_check
    check (status in ('active', 'grace', 'expired', 'cancelled', 'created', 'authenticated', 'pending', 'halted', 'completed'));

-- Backfill any existing Razorpay subscriptions
update public.noesis_subscriptions
set source = 'razorpay_legacy',
    product_slug = case when target_plan = 'atlas' then 'atlas' else 'embed' end,
    plan = coalesce(target_plan, 'free'),
    current_period_start = coalesce(current_period_start, current_start),
    current_period_end = coalesce(current_period_end, current_end),
    status = case when status in ('active', 'authenticated') then 'active' else status end
where provider = 'razorpay'
  and (source <> 'razorpay_legacy' or plan = 'free');

create unique index if not exists noesis_subscriptions_active_ws_prod_idx
  on public.noesis_subscriptions (workspace_id, product_slug)
  where status in ('active', 'grace');

-- 3. Single-use admin action tokens (server-only) ----------------------------
create table if not exists public.noesis_admin_actions (
  id                 uuid primary key default gen_random_uuid(),
  payment_request_id uuid not null references public.noesis_payment_requests (id) on delete cascade,
  action             text not null check (action in ('approve', 'reject')),
  token_hash         text not null unique,
  expires_at         timestamptz not null,
  used_at            timestamptz,
  created_at         timestamptz not null default now()
);

create index if not exists noesis_admin_actions_req_idx
  on public.noesis_admin_actions (payment_request_id, created_at desc);

alter table public.noesis_admin_actions enable row level security;
revoke all on public.noesis_admin_actions from anon, authenticated, noesis_app;

-- 4. Private storage bucket for payment proofs (JPG/PNG/PDF <= 5 MB) ---------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('noesis-payment-proofs', 'noesis-payment-proofs', false, 5242880, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do nothing;

-- 5. Update noesis_atlas_access to honour noesis_subscriptions (active/grace)
create or replace function public.noesis_atlas_access(p_workspace_id uuid, p_user_id uuid)
returns text
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_ws_plan    text;
  v_sub_status text;
begin
  if p_workspace_id is null or p_user_id is null then
    return 'not_member';
  end if;

  select w.plan into v_ws_plan
  from public.noesis_workspaces w
  join public.noesis_workspace_members m on m.workspace_id = w.id
  where w.id = p_workspace_id
    and m.user_id = p_user_id;

  if not found then
    return 'not_member';
  end if;

  if exists (
    select 1
    from public.noesis_subscriptions s
    where s.workspace_id = p_workspace_id
      and s.status in ('active', 'grace')
      and (s.product_slug = 'atlas' or s.plan in ('atlas', 'all'))
  ) then
    return 'ok';
  end if;

  -- If an Atlas/Suite subscription exists and is expired/cancelled, deny access.
  select s.status into v_sub_status
  from public.noesis_subscriptions s
  where s.workspace_id = p_workspace_id
    and (s.product_slug = 'atlas' or s.plan in ('atlas', 'all'))
  order by s.updated_at desc
  limit 1;

  if found and v_sub_status in ('expired', 'cancelled', 'halted', 'completed') then
    return 'no_plan';
  end if;

  -- Fallback for operator-granted workspaces (pnpm atlas:grant) or test fixtures without subscription rows
  if v_ws_plan in ('atlas', 'all') then
    return 'ok';
  end if;

  return 'no_plan';
end;
$$;

-- 6. Atomic approve / reject transaction RPC (service_role only) -------------
create or replace function public.noesis_decide_payment_request(
  p_request_id    uuid,
  p_admin_user_id uuid,
  p_decision      text,
  p_reason        text default null,
  p_action_id     uuid default null
)
returns table (
  applied         boolean,
  outcome         text,
  request_id      uuid,
  reference       text,
  workspace_id    uuid,
  user_id         uuid,
  product_slug    text,
  plan            text,
  period_months   integer,
  amount_inr      numeric,
  utr             text,
  period_end      timestamptz,
  current_status  text
)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_req          public.noesis_payment_requests%rowtype;
  v_act          public.noesis_admin_actions%rowtype;
  v_sub          public.noesis_subscriptions%rowtype;
  v_is_admin     boolean := false;
  v_now          timestamptz := pg_catalog.now();
  v_period_start timestamptz;
  v_period_end   timestamptz;
  v_old_plan     text;
begin
  if p_request_id is null
     or p_admin_user_id is null
     or p_decision not in ('approve', 'reject') then
    raise exception 'invalid_arguments' using errcode = 'invalid_parameter_value';
  end if;

  select u.is_platform_admin into v_is_admin
  from public.noesis_users u
  where u.id = p_admin_user_id
    and u.disabled_at is null;

  if coalesce(v_is_admin, false) = false then
    return query
      select false, 'forbidden'::text, p_request_id, null::text, null::uuid, null::uuid,
             null::text, null::text, null::integer, null::numeric, null::text, null::timestamptz, null::text;
    return;
  end if;

  if p_action_id is not null then
    select * into v_act
    from public.noesis_admin_actions a
    where a.id = p_action_id
      and a.payment_request_id = p_request_id
    for update;

    if not found then
      return query
        select false, 'invalid_token'::text, p_request_id, null::text, null::uuid, null::uuid,
               null::text, null::text, null::integer, null::numeric, null::text, null::timestamptz, null::text;
      return;
    end if;

    if v_act.used_at is not null then
      return query
        select false, 'token_used'::text, p_request_id, null::text, null::uuid, null::uuid,
               null::text, null::text, null::integer, null::numeric, null::text, null::timestamptz, null::text;
      return;
    end if;

    if v_act.expires_at <= v_now then
      return query
        select false, 'token_expired'::text, p_request_id, null::text, null::uuid, null::uuid,
               null::text, null::text, null::integer, null::numeric, null::text, null::timestamptz, null::text;
      return;
    end if;

    if v_act.action <> p_decision then
      return query
        select false, 'action_mismatch'::text, p_request_id, null::text, null::uuid, null::uuid,
               null::text, null::text, null::integer, null::numeric, null::text, null::timestamptz, null::text;
      return;
    end if;
  end if;

  select * into v_req
  from public.noesis_payment_requests r
  where r.id = p_request_id
  for update;

  if not found then
    return query
      select false, 'not_found'::text, p_request_id, null::text, null::uuid, null::uuid,
             null::text, null::text, null::integer, null::numeric, null::text, null::timestamptz, null::text;
    return;
  end if;

  if v_req.status <> 'submitted' then
    return query
      select false, 'already_decided'::text, v_req.id, v_req.reference, v_req.workspace_id, v_req.user_id,
             v_req.product_slug, v_req.plan, v_req.period_months, v_req.amount_inr, v_req.utr, null::timestamptz, v_req.status;
    return;
  end if;

  if p_decision = 'reject' and (p_reason is null or pg_catalog.btrim(p_reason) = '') then
    raise exception 'reject_reason_required' using errcode = 'invalid_parameter_value';
  end if;

  update public.noesis_payment_requests r
  set status = case when p_decision = 'approve' then 'approved' else 'rejected' end,
      decided_at = v_now,
      decided_by = p_admin_user_id,
      decision_reason = case when p_decision = 'reject' then pg_catalog.btrim(p_reason) else null end
  where r.id = v_req.id;

  update public.noesis_admin_actions a
  set used_at = v_now
  where a.payment_request_id = v_req.id
    and a.used_at is null;

  if p_decision = 'approve' then
    select * into v_sub
    from public.noesis_subscriptions s
    where s.workspace_id = v_req.workspace_id
      and s.product_slug = v_req.product_slug
      and s.status in ('active', 'grace')
    for update;

    if found then
      v_period_start := pg_catalog.greatest(v_now, coalesce(v_sub.current_period_end, v_now));
      v_period_end := v_period_start + pg_catalog.make_interval(months => v_req.period_months);

      update public.noesis_subscriptions s
      set plan = v_req.plan,
          target_plan = case when v_req.plan in ('starter', 'growth', 'atlas', 'all') then v_req.plan else s.target_plan end,
          status = 'active',
          source = 'upi_manual',
          provider = 'manual_upi',
          current_period_start = v_period_start,
          current_period_end = v_period_end,
          current_start = v_period_start,
          current_end = v_period_end,
          last_payment_request_id = v_req.id,
          cancelled_at = null
      where s.id = v_sub.id;
    else
      v_period_start := v_now;
      v_period_end := v_now + pg_catalog.make_interval(months => v_req.period_months);

      insert into public.noesis_subscriptions (
        workspace_id,
        product_slug,
        plan,
        target_plan,
        status,
        source,
        provider,
        current_period_start,
        current_period_end,
        current_start,
        current_end,
        last_payment_request_id,
        created_by
      )
      values (
        v_req.workspace_id,
        v_req.product_slug,
        v_req.plan,
        case when v_req.plan in ('starter', 'growth', 'atlas', 'all') then v_req.plan else null end,
        'active',
        'upi_manual',
        'manual_upi',
        v_period_start,
        v_period_end,
        v_period_start,
        v_period_end,
        v_req.id,
        v_req.user_id
      );
    end if;

    if v_req.plan in ('starter', 'growth', 'atlas', 'all') then
      select w.plan into v_old_plan
      from public.noesis_workspaces w
      where w.id = v_req.workspace_id
      for update;

      update public.noesis_workspaces w
      set plan = v_req.plan
      where w.id = v_req.workspace_id;
    end if;

    insert into public.noesis_audit_log (workspace_id, actor_id, action, target_type, target_id, metadata)
    values (
      v_req.workspace_id,
      p_admin_user_id,
      'workspace.plan_change',
      'payment_request',
      v_req.id::text,
      pg_catalog.jsonb_build_object(
        'source', 'upi_manual',
        'reference', v_req.reference,
        'utr', v_req.utr,
        'productSlug', v_req.product_slug,
        'plan', v_req.plan,
        'amountInr', v_req.amount_inr,
        'fromPlan', v_old_plan,
        'toPlan', v_req.plan,
        'periodEnd', v_period_end
      )
    );

    return query
      select true, 'approved'::text, v_req.id, v_req.reference, v_req.workspace_id, v_req.user_id,
             v_req.product_slug, v_req.plan, v_req.period_months, v_req.amount_inr, v_req.utr, v_period_end, 'approved'::text;
    return;
  else
    insert into public.noesis_audit_log (workspace_id, actor_id, action, target_type, target_id, metadata)
    values (
      v_req.workspace_id,
      p_admin_user_id,
      'billing.payment_rejected',
      'payment_request',
      v_req.id::text,
      pg_catalog.jsonb_build_object(
        'source', 'upi_manual',
        'reference', v_req.reference,
        'utr', v_req.utr,
        'productSlug', v_req.product_slug,
        'plan', v_req.plan,
        'reason', pg_catalog.btrim(p_reason)
      )
    );

    return query
      select true, 'rejected'::text, v_req.id, v_req.reference, v_req.workspace_id, v_req.user_id,
             v_req.product_slug, v_req.plan, v_req.period_months, v_req.amount_inr, v_req.utr, null::timestamptz, 'rejected'::text;
    return;
  end if;
end;
$$;

revoke execute on function public.noesis_decide_payment_request(uuid, uuid, text, text, uuid) from public, anon, authenticated, noesis_app;
grant execute on function public.noesis_decide_payment_request(uuid, uuid, text, text, uuid) to service_role;

