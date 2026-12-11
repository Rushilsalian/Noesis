-- Lineage billing (docs/specs/lineage-platform.md section 6, M7). Not pushed: review first.
--
-- 1. noesis_decide_payment_request: explicit guard so approving a 'lineage' payment creates or extends
--    noesis_subscriptions(workspace_id, 'lineage') and NEVER changes noesis_workspaces.plan. (The old plan
--    list already excluded lineage_* plans; the product_slug check makes the rule explicit and audit-logs
--    lineage approvals as billing.subscription_change instead of workspace.plan_change.)
-- 2. noesis_lineage_usage: one membership-checked usage read for plan limits. noesis_datasources has no
--    noesis_app grants (server-only) and members only see their own reports, so the entitlement check
--    cannot count them under RLS directly. The scans table arrives in M8; until then those counts are 0.
--
-- Members can already read their workspace's noesis_subscriptions and noesis_payment_requests under RLS as
-- noesis_app (policies noesis_subscriptions_select and noesis_payment_requests_select, viewer role).

-- 1. Approval guard ---------------------------------------------------------------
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

    -- Guard: noesis_workspaces.plan holds only the Embed, Atlas and Suite plan. A Lineage
    -- subscription (product_slug = 'lineage') must never change it.
    if v_req.product_slug <> 'lineage' and v_req.plan in ('starter', 'growth', 'atlas', 'all') then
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
      case when v_req.product_slug = 'lineage' then 'billing.subscription_change' else 'workspace.plan_change' end,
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


-- 2. Usage counts for Lineage plan limits --------------------------------------
create or replace function public.noesis_lineage_usage(
  p_workspace_id uuid,
  p_month_start  timestamptz
)
returns table (
  hosted_scans_month  integer,
  datasource_count    integer,
  stored_scan_count   integer,
  private_report_count integer,
  member_count        integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- Caller must belong to the workspace (noesis.user_id comes from withUserRls).
  if p_workspace_id is null or not public.noesis_is_member(p_workspace_id, 'viewer') then
    raise exception 'noesis_not_member' using errcode = '42501';
  end if;

  select pg_catalog.count(*)::integer into datasource_count
  from public.noesis_datasources d
  where d.workspace_id = p_workspace_id
    and d.type <> 'demo'::public.noesis_datasource_type;

  select pg_catalog.count(*)::integer into private_report_count
  from public.noesis_lineage_reports r
  where r.workspace_id = p_workspace_id
    and r.visibility = 'private';

  select pg_catalog.count(*)::integer into member_count
  from public.noesis_workspace_members m
  where m.workspace_id = p_workspace_id;

  hosted_scans_month := 0;
  stored_scan_count := 0;
  -- noesis_lineage_scans is created in M8; count it only once it exists.
  if pg_catalog.to_regclass('public.noesis_lineage_scans') is not null then
    execute 'select pg_catalog.count(*)::integer from public.noesis_lineage_scans '
         || 'where workspace_id = $1 and origin = ''hosted'' and created_at >= $2'
      into hosted_scans_month using p_workspace_id, p_month_start;
    execute 'select pg_catalog.count(*)::integer from public.noesis_lineage_scans '
         || 'where workspace_id = $1 and status <> ''failed'''
      into stored_scan_count using p_workspace_id;
  end if;

  return next;
end;
$$;

revoke execute on function public.noesis_lineage_usage(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.noesis_lineage_usage(uuid, timestamptz) to noesis_app;
