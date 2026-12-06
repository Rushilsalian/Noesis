-- Manual UPI payment verification workflow: QR + proof upload + signed email approval/rejection.
-- Shared Supabase project: every object is prefixed `noesis_` and has RLS enabled.

-- 1. Allow manual UPI alongside Razorpay in noesis_subscriptions.
alter table public.noesis_subscriptions
  drop constraint if exists noesis_subscriptions_provider_check,
  add constraint noesis_subscriptions_provider_check
    check (provider in ('razorpay', 'manual_upi'));

-- 2. Manual UPI payment submissions awaiting admin email verification (members read; writes via service_role only).
create table if not exists public.noesis_manual_payments (
  id                    uuid primary key default gen_random_uuid(),
  workspace_id          uuid not null references public.noesis_workspaces (id) on delete cascade,
  submitted_by          uuid references auth.users (id) on delete set null,
  submitter_email       text not null,
  target_plan           text not null check (target_plan in ('starter', 'growth', 'atlas', 'all')),
  amount_inr            integer not null check (amount_inr > 0),
  upi_id                text not null,
  utr_reference         text not null,
  proof_filename        text not null,
  proof_mime_type       text not null check (proof_mime_type in ('image/png', 'image/jpeg', 'image/webp', 'application/pdf')),
  proof_size_bytes      integer not null check (proof_size_bytes > 0 and proof_size_bytes <= 5242880),
  proof_sha256          text not null check (proof_sha256 ~ '^[0-9a-f]{64}$'),
  status                text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_token_jti      text not null,
  reviewer_note         text,
  reviewed_at           timestamptz,
  reviewed_email_status text not null default 'pending' check (reviewed_email_status in ('pending', 'sent', 'skipped', 'failed')),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index if not exists noesis_manual_payments_ws_idx
  on public.noesis_manual_payments (workspace_id, created_at desc);

drop trigger if exists noesis_manual_payments_updated_at on public.noesis_manual_payments;
create trigger noesis_manual_payments_updated_at
  before update on public.noesis_manual_payments
  for each row execute function public.noesis_set_updated_at();

alter table public.noesis_manual_payments enable row level security;
revoke all on public.noesis_manual_payments from anon, authenticated;
revoke truncate, references, trigger, maintain on public.noesis_manual_payments from anon, authenticated;
grant select on public.noesis_manual_payments to authenticated;

drop policy if exists noesis_manual_payments_select on public.noesis_manual_payments;
create policy noesis_manual_payments_select on public.noesis_manual_payments
  for select to authenticated
  using (public.noesis_is_member(workspace_id, 'viewer'));

-- 3. Atomic single-use manual payment approval/rejection RPC (service_role only).
create or replace function public.noesis_review_manual_payment(
  p_payment_id uuid,
  p_decision   text,
  p_review_jti text,
  p_note       text default null
)
returns table (
  applied         boolean,
  outcome         text,
  workspace_id    uuid,
  target_plan     text,
  submitter_email text,
  utr_reference   text,
  amount_inr      integer,
  current_status  text
)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_pay      public.noesis_manual_payments%rowtype;
  v_old_plan text;
  v_now      timestamptz := pg_catalog.now();
begin
  if p_payment_id is null
     or p_decision not in ('approved', 'rejected')
     or p_review_jti is null
     or pg_catalog.btrim(p_review_jti) = '' then
    raise exception 'invalid_arguments' using errcode = 'invalid_parameter_value';
  end if;

  select * into v_pay
  from public.noesis_manual_payments p
  where p.id = p_payment_id
  for update;

  if not found then
    return query
      select false, 'not_found'::text, null::uuid, null::text, null::text, null::text, null::integer, null::text;
    return;
  end if;

  if v_pay.status <> 'pending' then
    return query
      select false, 'already_reviewed'::text, v_pay.workspace_id, v_pay.target_plan,
             v_pay.submitter_email, v_pay.utr_reference, v_pay.amount_inr, v_pay.status;
    return;
  end if;

  if v_pay.review_token_jti <> p_review_jti then
    return query
      select false, 'invalid_token'::text, v_pay.workspace_id, v_pay.target_plan,
             v_pay.submitter_email, v_pay.utr_reference, v_pay.amount_inr, v_pay.status;
    return;
  end if;

  update public.noesis_manual_payments p
  set status = p_decision,
      reviewer_note = p_note,
      reviewed_at = v_now
  where p.id = v_pay.id;

  if p_decision = 'approved' then
    select w.plan into v_old_plan
    from public.noesis_workspaces w
    where w.id = v_pay.workspace_id
    for update;

    update public.noesis_workspaces w
    set plan = v_pay.target_plan
    where w.id = v_pay.workspace_id;

    insert into public.noesis_subscriptions (
      workspace_id,
      provider,
      razorpay_subscription_id,
      razorpay_plan_id,
      target_plan,
      status,
      current_start,
      current_end,
      created_by
    )
    values (
      v_pay.workspace_id,
      'manual_upi',
      'upi_' || v_pay.id::text,
      'manual_upi_' || v_pay.target_plan,
      v_pay.target_plan,
      'active',
      v_now,
      v_now + interval '30 days',
      v_pay.submitted_by
    )
    on conflict (razorpay_subscription_id) do nothing;

    insert into public.noesis_audit_log (workspace_id, action, target_type, target_id, metadata)
    values (
      v_pay.workspace_id,
      'workspace.plan_change',
      'manual_payment',
      v_pay.id::text,
      pg_catalog.jsonb_build_object(
        'source', 'manual_upi',
        'utr', v_pay.utr_reference,
        'amountInr', v_pay.amount_inr,
        'fromPlan', v_old_plan,
        'toPlan', v_pay.target_plan
      )
    );
  else
    insert into public.noesis_audit_log (workspace_id, action, target_type, target_id, metadata)
    values (
      v_pay.workspace_id,
      'billing.manual_payment_rejected',
      'manual_payment',
      v_pay.id::text,
      pg_catalog.jsonb_build_object(
        'source', 'manual_upi',
        'utr', v_pay.utr_reference,
        'targetPlan', v_pay.target_plan
      )
    );
  end if;

  return query
    select true, p_decision, v_pay.workspace_id, v_pay.target_plan,
           v_pay.submitter_email, v_pay.utr_reference, v_pay.amount_inr, p_decision;
end;
$$;

revoke execute on function public.noesis_review_manual_payment(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.noesis_review_manual_payment(uuid, text, text, text) to service_role;

