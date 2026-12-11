import { createServiceSupabase } from '@noesis/db/service';
import { isNoesisMailConfigured } from '@noesis/mail';
import {
  PlanSlug,
  SubscriptionSource,
  SubscriptionStatus,
  type BillingSubscription,
  type BillingSummaryResponse,
  type QueryResult,
  type UsageDashboardResponse,
} from '@noesis/shared';
import type { Db } from '../db';
import { fail, ok, requireRole, type EResult } from '../embed/result';
import { getWorkspacePlan } from './limits';
import { isTestPlanEnabled } from './plans-config';
import { isUpiConfigured, listWorkspacePaymentRequests } from './upi-payments';

export interface BillingDeps {
  db?: Db;
  now?: () => Date;
  env?: Record<string, string | undefined>;
}

const VALID_SUBSCRIPTION_STATUSES = new Set<string>(SubscriptionStatus.options);
const VALID_SUBSCRIPTION_SOURCES = new Set<string>(SubscriptionSource.options);

function normalizeSubscriptionStatus(raw: string | undefined | null): BillingSubscription['status'] {
  if (raw && VALID_SUBSCRIPTION_STATUSES.has(raw)) {
    return raw as BillingSubscription['status'];
  }
  if (raw === 'authenticated') return 'active';
  if (raw === 'halted' || raw === 'completed') return 'expired';
  return 'expired';
}

function normalizeSubscriptionSource(raw: string | undefined | null): BillingSubscription['source'] {
  if (raw && VALID_SUBSCRIPTION_SOURCES.has(raw)) {
    return raw as BillingSubscription['source'];
  }
  return 'upi_manual';
}

function monthStartIso(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)).toISOString();
}

function daysAgoDateStr(now: Date, days: number): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - (days - 1));
  return d.toISOString().slice(0, 10);
}

function resolveDb(deps?: BillingDeps): Db {
  return deps?.db ?? (createServiceSupabase() as unknown as Db);
}

function toSubscriptionDto(row: {
  id: string;
  workspace_id: string;
  product_slug: string;
  plan: string;
  target_plan: string | null;
  status: string;
  source: string;
  current_period_start: string | null;
  current_period_end: string | null;
  current_start: string | null;
  current_end: string | null;
  cancelled_at: string | null;
}): BillingSubscription {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    productSlug: row.product_slug || 'embed',
    plan: row.plan !== 'free' ? row.plan : row.target_plan || 'free',
    status: normalizeSubscriptionStatus(row.status),
    source: normalizeSubscriptionSource(row.source),
    currentPeriodStart: row.current_period_start ?? row.current_start,
    currentPeriodEnd: row.current_period_end ?? row.current_end,
    cancelledAt: row.cancelled_at,
  };
}

/** Reads workspace plan, current month usage counters, active subscriptions, and UPI payment requests. */
export async function getBillingSummary(
  userId: string,
  workspaceId: string,
  deps?: BillingDeps,
): Promise<EResult<BillingSummaryResponse>> {
  const db = resolveDb(deps);
  const access = await requireRole(db, userId, workspaceId, 'viewer');
  if (!access.ok) return access.result;

  const env = deps?.env ?? process.env;
  const now = deps?.now ? deps.now() : new Date();
  const [def, summaryRes, subsRes, paymentRequests] = await Promise.all([
    getWorkspacePlan(db, workspaceId),
    db.rpc('noesis_usage_month_summary', {
      p_workspace_id: workspaceId,
      p_month_start: monthStartIso(now),
    }),
    db
      .from('noesis_subscriptions')
      .select(
        'id, workspace_id, product_slug, plan, target_plan, status, source, current_period_start, current_period_end, current_start, current_end, cancelled_at',
      )
      .eq('workspace_id', workspaceId)
      // Filter Lineage rows in the query, before the limit, so they can never crowd out Embed rows.
      .neq('product_slug', 'lineage')
      .order('updated_at', { ascending: false })
      .limit(10),
    listWorkspacePaymentRequests(db, workspaceId),
  ]);

  const planParsed = PlanSlug.safeParse(def.slug);
  const plan = planParsed.success ? planParsed.data : 'free';
  // The console shows Embed, Atlas and Suite billing only; Lineage billing lives in the Lineage app.
  const subscriptions = (subsRes.data ?? []).filter((r) => r.product_slug !== 'lineage').map(toSubscriptionDto);
  const activeSub =
    subscriptions.find((s) => s.status === 'active' || s.status === 'grace') ?? subscriptions[0] ?? null;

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
    subscription: activeSub,
    subscriptions,
    upiConfigured: isUpiConfigured(env),
    mailConfigured: isNoesisMailConfigured(env),
    testPlanEnabled: isTestPlanEnabled(env),
    paymentRequests: paymentRequests.filter((r) => r.productSlug !== 'lineage'),
  });
}

/** Queries 30-day (or N-day) daily query volume, cache hits, p95 latency, and daily MAVs. */
export async function getUsageDashboard(
  userId: string,
  workspaceId: string,
  rangeDays = 30,
  deps?: BillingDeps,
): Promise<EResult<UsageDashboardResponse>> {
  const db = resolveDb(deps);
  const access = await requireRole(db, userId, workspaceId, 'viewer');
  if (!access.ok) return access.result;

  const days = Math.min(90, Math.max(1, Math.trunc(rangeDays)));
  const now = deps?.now ? deps.now() : new Date();
  const sinceDate = daysAgoDateStr(now, days);
  const sinceIso = `${sinceDate}T00:00:00.000Z`;
  const monthStart = monthStartIso(now);

  const [rollupRes, rawQueryRes, viewerEventsRes, monthSummaryRes] = await Promise.all([
    db
      .from('noesis_query_log_daily')
      .select('day, query_count, cache_hits, latency_p95_ms')
      .eq('workspace_id', workspaceId)
      .gte('day', sinceDate)
      .order('day', { ascending: true }),
    db
      .from('noesis_query_log')
      .select('created_at, status, latency_ms')
      .eq('workspace_id', workspaceId)
      .gte('created_at', sinceIso)
      .order('created_at', { ascending: true })
      .limit(5000),
    db
      .from('noesis_usage_events')
      .select('occurred_at, metadata')
      .eq('workspace_id', workspaceId)
      .eq('event_type', 'embed.viewer_seen')
      .gte('occurred_at', sinceIso)
      .limit(10000),
    db.rpc('noesis_usage_month_summary', {
      p_workspace_id: workspaceId,
      p_month_start: monthStart,
    }),
  ]);

  if (rollupRes.error && rawQueryRes.error) return fail('internal');

  const dayMap = new Map<string, { queries: number; cacheHits: number; latencies: number[]; p95?: number }>();
  for (let i = 0; i < days; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1 - i)));
    dayMap.set(d.toISOString().slice(0, 10), { queries: 0, cacheHits: 0, latencies: [] });
  }

  for (const r of rollupRes.data ?? []) {
    const slot = dayMap.get(r.day);
    if (!slot) continue;
    slot.queries += Number(r.query_count ?? 0);
    slot.cacheHits += Number(r.cache_hits ?? 0);
    if (typeof r.latency_p95_ms === 'number') slot.p95 = r.latency_p95_ms;
  }

  for (const r of rawQueryRes.data ?? []) {
    const day = r.created_at.slice(0, 10);
    const slot = dayMap.get(day);
    if (!slot) continue;
    if (slot.p95 !== undefined) continue;
    slot.queries += 1;
    if (r.status === 'cache_hit') slot.cacheHits += 1;
    if (typeof r.latency_ms === 'number') slot.latencies.push(r.latency_ms);
  }

  let totalQueries = 0;
  let totalHits = 0;
  const allP95: number[] = [];
  const queryRows: [string, number, number][] = [];

  for (const [day, slot] of dayMap.entries()) {
    totalQueries += slot.queries;
    totalHits += slot.cacheHits;
    if (slot.p95 !== undefined) {
      allP95.push(slot.p95);
    } else if (slot.latencies.length > 0) {
      const sorted = [...slot.latencies].sort((a, b) => a - b);
      const idx = Math.min(sorted.length - 1, Math.floor(0.95 * (sorted.length - 1)));
      allP95.push(sorted[idx] ?? 0);
    }
    queryRows.push([day, slot.queries, slot.cacheHits]);
  }

  const dailyViewers = new Map<string, Set<string>>();
  for (const day of dayMap.keys()) {
    dailyViewers.set(day, new Set());
  }
  for (const ev of viewerEventsRes.data ?? []) {
    const day = ev.occurred_at.slice(0, 10);
    const set = dailyViewers.get(day);
    if (!set) continue;
    const meta = ev.metadata as Record<string, unknown> | null;
    const vh = typeof meta?.viewerHash === 'string' ? meta.viewerHash : null;
    if (vh) set.add(vh);
  }

  const mavRows: [string, number][] = [...dailyViewers.entries()].map(([day, set]) => [day, set.size]);
  const summaryRow = Array.isArray(monthSummaryRes.data) ? monthSummaryRes.data[0] : monthSummaryRes.data;
  const mavMonth = Number(summaryRow?.mav_count ?? 0);
  const cacheHitPct = totalQueries > 0 ? Math.round((totalHits / totalQueries) * 1000) / 10 : 0;
  const p95LatencyMs =
    allP95.length > 0 ? Math.round((allP95.reduce((a, b) => a + b, 0) / allP95.length) * 10) / 10 : 0;

  const dailyQueries: QueryResult = {
    columns: [
      { key: 'day', label: 'Day', role: 'dimension', type: 'string' },
      { key: 'queries', label: 'Queries', role: 'measure', type: 'measure' },
      { key: 'cache_hits', label: 'Cache hits', role: 'measure', type: 'measure' },
    ],
    rows: queryRows,
    rowCount: queryRows.length,
    truncated: false,
    cache: 'bypass',
    durationMs: 1,
  };

  const dailyMav: QueryResult = {
    columns: [
      { key: 'day', label: 'Day', role: 'dimension', type: 'string' },
      { key: 'mav', label: 'Active viewers', role: 'measure', type: 'measure' },
    ],
    rows: mavRows,
    rowCount: mavRows.length,
    truncated: false,
    cache: 'bypass',
    durationMs: 1,
  };

  return ok({
    workspaceId,
    rangeDays: days,
    kpis: {
      queries30d: totalQueries,
      cacheHitPct,
      p95LatencyMs,
      mavMonth,
    },
    dailyQueries,
    dailyMav,
  });
}
