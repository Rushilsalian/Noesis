import { createServiceSupabase } from '@noesis/db/service';
import {
  getPlanDefinition,
  PlanSlug,
  PaidPlanSlug,
  SubscriptionStatus,
  type BillingSubscription,
  type BillingSummaryResponse,
  type CancelSubscriptionRequest,
  type CheckoutRequest,
  type CheckoutResponse,
  type QueryResult,
  type UsageDashboardResponse,
} from '@noesis/shared';
import type { Db } from '../db';
import { fail, ok, requireRole, type EResult } from '../embed/result';
import {
  cancelRazorpaySubscription,
  createRazorpaySubscription,
  getRazorpayCheckoutConfig,
  getRazorpayPlanId,
  isBillingConfigured,
  sha256Hex,
} from './razorpay';
import { getManualUpiConfig, listWorkspaceManualPayments } from './manual-upi';

export interface BillingDeps {
  db?: Db;
  now?: () => Date;
  fetch?: typeof fetch;
}

const VALID_SUBSCRIPTION_STATUSES = new Set<string>(SubscriptionStatus.options);

function normalizeSubscriptionStatus(raw: string | undefined | null): SubscriptionStatus {
  if (raw === 'paused') return 'pending';
  if (raw === 'resumed') return 'active';
  if (raw && VALID_SUBSCRIPTION_STATUSES.has(raw)) {
    return raw as SubscriptionStatus;
  }
  return 'created';
}

function monthStartIso(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)).toISOString();
}

function daysAgoDateStr(now: Date, days: number): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - (days - 1));
  return d.toISOString().slice(0, 10);
}

function unixSecondsToIso(v: unknown): string | null {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return null;
  return new Date(v * 1000).toISOString();
}

function resolveDb(deps?: BillingDeps): Db {
  return deps?.db ?? (createServiceSupabase() as unknown as Db);
}

function toSubscriptionDto(row: {
  id: string;
  razorpay_subscription_id: string;
  status: string;
  target_plan: string;
  current_start: string | null;
  current_end: string | null;
  cancelled_at: string | null;
}): BillingSubscription {
  const targetPlanParsed = PaidPlanSlug.safeParse(row.target_plan);
  return {
    id: row.id,
    razorpaySubscriptionId: row.razorpay_subscription_id,
    status: normalizeSubscriptionStatus(row.status),
    targetPlan: targetPlanParsed.success ? targetPlanParsed.data : 'starter',
    currentStart: row.current_start,
    currentEnd: row.current_end,
    cancelledAt: row.cancelled_at,
  };
}

/** Reads workspace plan, current month usage counters, and active Razorpay subscription. */
export async function getBillingSummary(
  userId: string,
  workspaceId: string,
  deps?: BillingDeps,
): Promise<EResult<BillingSummaryResponse>> {
  const db = resolveDb(deps);
  const access = await requireRole(db, userId, workspaceId, 'viewer');
  if (!access.ok) return access.result;

  const now = deps?.now ? deps.now() : new Date();
  const [wsRes, summaryRes, subRes, manualPayments] = await Promise.all([
    db.from('noesis_workspaces').select('plan').eq('id', workspaceId).single(),
    db.rpc('noesis_usage_month_summary', {
      p_workspace_id: workspaceId,
      p_month_start: monthStartIso(now),
    }),
    db
      .from('noesis_subscriptions')
      .select('id, razorpay_subscription_id, status, target_plan, current_start, current_end, cancelled_at')
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    listWorkspaceManualPayments(db, workspaceId),
  ]);

  if (wsRes.error || !wsRes.data) return fail('not_found');

  const planParsed = PlanSlug.safeParse(wsRes.data.plan);
  const plan = planParsed.success ? planParsed.data : 'free';
  const def = getPlanDefinition(plan);

  const summaryRow = Array.isArray(summaryRes.data) ? summaryRes.data[0] : summaryRes.data;
  const dashboards = Number(summaryRow?.dashboards_count ?? 0);
  const mav = Number(summaryRow?.mav_count ?? 0);
  const embedQueries = Number(summaryRow?.queries_count ?? 0);
  const cacheHits = Number(summaryRow?.cache_hits ?? 0);
  const cacheHitRate = embedQueries > 0 ? Math.min(1, cacheHits / embedQueries) : 0;

  return ok({
    workspaceId,
    plan,
    planName: def.name,
    monthlyInr: def.monthlyInr,
    limits: {
      maxDashboards: def.maxDashboards,
      maxMav: def.maxMav,
      atlasCities: def.atlasCities,
      hideBranding: def.hideBranding,
    },
    usage: {
      dashboards,
      mav,
      embedQueries,
      cacheHitRate,
    },
    subscription: subRes.data ? toSubscriptionDto(subRes.data) : null,
    billingConfigured: isBillingConfigured(),
    manualUpi: getManualUpiConfig(),
    manualPayments,
  });
}

/** Creates a Razorpay subscription checkout session for an admin/owner. */
export async function createBillingCheckout(
  userId: string,
  req: CheckoutRequest,
  deps?: BillingDeps,
): Promise<EResult<CheckoutResponse>> {
  const db = resolveDb(deps);
  const access = await requireRole(db, userId, req.workspaceId, 'admin');
  if (!access.ok) return access.result;

  const cfg = getRazorpayCheckoutConfig();
  if (!cfg) return fail('billing_unconfigured');
  const planId = getRazorpayPlanId(cfg, req.plan);
  if (!planId) return fail('billing_unconfigured');

  let rzp: Awaited<ReturnType<typeof createRazorpaySubscription>>;
  try {
    rzp = await createRazorpaySubscription(
      cfg,
      { workspaceId: req.workspaceId, plan: req.plan, planId },
      deps?.fetch,
    );
  } catch {
    return fail('internal');
  }

  const status = normalizeSubscriptionStatus(rzp.status);
  const { error: insertErr } = await db.from('noesis_subscriptions').insert({
    workspace_id: req.workspaceId,
    provider: 'razorpay',
    razorpay_subscription_id: rzp.id,
    razorpay_plan_id: planId,
    target_plan: req.plan,
    status,
    current_start: rzp.currentStart,
    current_end: rzp.currentEnd,
    created_by: userId,
  });
  if (insertErr) return fail('internal');

  await db.from('noesis_audit_log').insert({
    workspace_id: req.workspaceId,
    actor_id: userId,
    action: 'billing.checkout_created',
    target_type: 'subscription',
    target_id: rzp.id,
    metadata: { targetPlan: req.plan, status },
  });

  return ok(
    {
      subscriptionId: rzp.id,
      shortUrl: rzp.shortUrl,
      keyId: cfg.keyId,
      plan: req.plan,
    },
    201,
  );
}

/** Cancels the latest active/pending Razorpay subscription at billing cycle end. */
export async function cancelBillingSubscription(
  userId: string,
  req: CancelSubscriptionRequest,
  deps?: BillingDeps,
): Promise<EResult<BillingSummaryResponse>> {
  const db = resolveDb(deps);
  const access = await requireRole(db, userId, req.workspaceId, 'admin');
  if (!access.ok) return access.result;

  const { data: sub, error: subErr } = await db
    .from('noesis_subscriptions')
    .select('id, razorpay_subscription_id, status')
    .eq('workspace_id', req.workspaceId)
    .in('status', ['created', 'authenticated', 'active', 'pending'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (subErr) return fail('internal');
  if (!sub) return fail('not_found');

  const cfg = getRazorpayCheckoutConfig();
  if (!cfg) return fail('billing_unconfigured');

  let rzp: Awaited<ReturnType<typeof cancelRazorpaySubscription>>;
  try {
    rzp = await cancelRazorpaySubscription(cfg, sub.razorpay_subscription_id, true, deps?.fetch);
  } catch {
    return fail('internal');
  }

  const nowIso = (deps?.now ? deps.now() : new Date()).toISOString();
  const nextStatus =
    rzp.status === 'cancelled'
      ? 'cancelled'
      : normalizeSubscriptionStatus(sub.status);

  const { error: updErr } = await db
    .from('noesis_subscriptions')
    .update({
      status: nextStatus,
      cancelled_at: nowIso,
      ...(rzp.currentEnd ? { current_end: rzp.currentEnd } : {}),
    })
    .eq('id', sub.id);

  if (updErr) return fail('internal');

  await db.from('noesis_audit_log').insert({
    workspace_id: req.workspaceId,
    actor_id: userId,
    action: 'billing.subscription_cancel_requested',
    target_type: 'subscription',
    target_id: sub.razorpay_subscription_id,
    metadata: { status: nextStatus },
  });

  return getBillingSummary(userId, req.workspaceId, deps);
}

/** Aggregates daily queries, cache hits, P95 latency, and distinct MAV time series for the usage dashboard. */
export async function getWorkspaceUsageDashboard(
  userId: string,
  workspaceId: string,
  rangeDays = 30,
  deps?: BillingDeps,
): Promise<EResult<UsageDashboardResponse>> {
  const db = resolveDb(deps);
  const access = await requireRole(db, userId, workspaceId, 'viewer');
  if (!access.ok) return access.result;

  const days = Math.max(1, Math.min(90, Math.trunc(rangeDays)));
  const now = deps?.now ? deps.now() : new Date();
  const cutoffDay = daysAgoDateStr(now, days);
  const cutoffIso = `${cutoffDay}T00:00:00.000Z`;

  const [dailyRes, mavEventsRes, summaryRes] = await Promise.all([
    db
      .from('noesis_query_log_daily')
      .select('day, query_count, cache_hits, latency_p95_ms')
      .eq('workspace_id', workspaceId)
      .gte('day', cutoffDay)
      .order('day', { ascending: true }),
    db
      .from('noesis_usage_events')
      .select('occurred_at, metadata')
      .eq('workspace_id', workspaceId)
      .eq('event_type', 'embed.viewer_seen')
      .gte('occurred_at', cutoffIso)
      .limit(5000),
    db.rpc('noesis_usage_month_summary', {
      p_workspace_id: workspaceId,
      p_month_start: monthStartIso(now),
    }),
  ]);

  if (dailyRes.error || mavEventsRes.error) return fail('internal');

  const dayQueries = new Map<string, { queries: number; cacheHits: number }>();
  let totalQueries = 0;
  let totalCacheHits = 0;
  let maxP95 = 0;

  for (const row of dailyRes.data ?? []) {
    const existing = dayQueries.get(row.day) ?? { queries: 0, cacheHits: 0 };
    existing.queries += row.query_count;
    existing.cacheHits += row.cache_hits;
    dayQueries.set(row.day, existing);
    totalQueries += row.query_count;
    totalCacheHits += row.cache_hits;
    if (typeof row.latency_p95_ms === 'number' && row.latency_p95_ms > maxP95) {
      maxP95 = row.latency_p95_ms;
    }
  }

  const dayViewers = new Map<string, Set<string>>();
  for (const ev of mavEventsRes.data ?? []) {
    const day = ev.occurred_at.slice(0, 10);
    const meta = ev.metadata as Record<string, unknown> | null;
    const hash = meta && typeof meta.viewerHash === 'string' ? meta.viewerHash : null;
    if (!hash) continue;
    let set = dayViewers.get(day);
    if (!set) {
      set = new Set<string>();
      dayViewers.set(day, set);
    }
    set.add(hash);
  }

  const dailyQueries: QueryResult = {
    columns: [
      { key: 'day', label: 'Day', role: 'dimension', type: 'date' },
      { key: 'queries', label: 'Queries', role: 'measure', type: 'measure' },
      { key: 'cache_hits', label: 'Cache hits', role: 'measure', type: 'measure' },
    ],
    rows: [...dayQueries.entries()].map(([day, agg]) => [day, agg.queries, agg.cacheHits]),
    rowCount: dayQueries.size,
    truncated: false,
    cache: 'bypass',
    durationMs: 1,
  };

  const sortedMavDays = [...dayViewers.entries()].sort(([a], [b]) => a.localeCompare(b));
  const dailyMav: QueryResult = {
    columns: [
      { key: 'day', label: 'Day', role: 'dimension', type: 'date' },
      { key: 'mav', label: 'Unique viewers', role: 'measure', type: 'measure' },
    ],
    rows: sortedMavDays.map(([day, set]) => [day, set.size]),
    rowCount: sortedMavDays.length,
    truncated: false,
    cache: 'bypass',
    durationMs: 1,
  };

  const summaryRow = Array.isArray(summaryRes.data) ? summaryRes.data[0] : summaryRes.data;
  const mavMonth = Number(summaryRow?.mav_count ?? 0);
  const cacheHitPct = totalQueries > 0 ? Math.round((totalCacheHits / totalQueries) * 1000) / 10 : 0;

  return ok({
    workspaceId,
    rangeDays: days,
    kpis: {
      queries30d: totalQueries,
      cacheHitPct,
      p95LatencyMs: maxP95,
      mavMonth,
    },
    dailyQueries,
    dailyMav,
  });
}

function mapEventStatus(eventType: string, entityStatus: unknown): SubscriptionStatus {
  switch (eventType) {
    case 'subscription.activated':
    case 'subscription.resumed':
    case 'subscription.charged':
      return 'active';
    case 'subscription.authenticated':
      return 'authenticated';
    case 'subscription.pending':
    case 'subscription.paused':
      return 'pending';
    case 'subscription.halted':
      return 'halted';
    case 'subscription.cancelled':
      return 'cancelled';
    case 'subscription.completed':
      return 'completed';
    default:
      return normalizeSubscriptionStatus(typeof entityStatus === 'string' ? entityStatus : null);
  }
}

export interface WebhookOutcome {
  duplicate: boolean;
  applied: boolean;
  workspaceId: string | null;
  newPlan: string | null;
}

/** Verifies and atomically applies a Razorpay subscription lifecycle webhook event. */
export async function applyRazorpayWebhookEvent(
  args: { eventId: string; rawBody: string; payload: unknown },
  deps?: BillingDeps,
): Promise<EResult<WebhookOutcome>> {
  const bodyObj =
    args.payload && typeof args.payload === 'object' ? (args.payload as Record<string, unknown>) : null;
  if (!bodyObj || typeof bodyObj.event !== 'string' || !bodyObj.event) {
    return fail('validation_failed', [{ path: 'event', message: 'Missing Razorpay event name.' }]);
  }

  const eventType = bodyObj.event;
  const payloadObj =
    bodyObj.payload && typeof bodyObj.payload === 'object'
      ? (bodyObj.payload as Record<string, unknown>)
      : null;
  const subWrapper =
    payloadObj?.subscription && typeof payloadObj.subscription === 'object'
      ? (payloadObj.subscription as Record<string, unknown>)
      : null;
  const entity =
    subWrapper?.entity && typeof subWrapper.entity === 'object'
      ? (subWrapper.entity as Record<string, unknown>)
      : null;

  const subId = entity && typeof entity.id === 'string' ? entity.id : '';
  if (!subId) {
    return ok({ duplicate: false, applied: false, workspaceId: null, newPlan: null });
  }

  const db = resolveDb(deps);
  const status = mapEventStatus(eventType, entity?.status);
  const payloadHash = sha256Hex(args.rawBody);

  const currentStart = unixSecondsToIso(entity?.current_start);
  const currentEnd = unixSecondsToIso(entity?.current_end);
  const cancelledAt =
    status === 'cancelled'
      ? unixSecondsToIso(entity?.ended_at) ?? (deps?.now ? deps.now() : new Date()).toISOString()
      : null;

  const { data, error } = await db.rpc('noesis_apply_razorpay_event', {
    p_event_id: args.eventId,
    p_event_type: eventType,
    p_payload_hash: payloadHash,
    p_razorpay_sub_id: subId,
    p_status: status,
    ...(currentStart ? { p_current_start: currentStart } : {}),
    ...(currentEnd ? { p_current_end: currentEnd } : {}),
    ...(cancelledAt ? { p_cancelled_at: cancelledAt } : {}),
  });

  if (error) return fail('internal');
  const row = Array.isArray(data) ? data[0] : data;
  return ok({
    duplicate: Boolean(row?.duplicate),
    applied: Boolean(row?.applied),
    workspaceId: row?.workspace_id ?? null,
    newPlan: row?.new_plan ?? null,
  });
}
