import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFakeDb, USER, WS, type Call, type Reply } from '../embed/test-fakes';

const h = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.db }));

import { getBillingSummary, getUsageDashboard } from './service';

const SUB_UUID = '99999999-9999-4999-8999-999999999999';

let role: string | null;
let workspacePlan: string;
let subscriptionRows: Record<string, unknown>[];
let fake: ReturnType<typeof makeFakeDb>;

const replies = (c: Call): Reply => {
  switch (c.table) {
    case 'noesis_workspace_members':
      return { data: role ? { role } : null };
    case 'noesis_workspaces':
      return { data: { plan: workspacePlan } };
    case 'noesis_subscriptions':
      return { data: subscriptionRows };
    case 'noesis_payment_requests':
      return { data: [] };
    case 'noesis_usage_month_summary':
      return { data: [{ dashboards_count: 2, mav_count: 18, queries_count: 250, cache_hits: 200 }] };
    case 'noesis_query_log_daily':
      return { data: [{ day: '2026-12-01', query_count: 100, cache_hits: 80, latency_p95_ms: 42 }] };
    case 'noesis_query_log':
      return { data: [] };
    case 'noesis_usage_events':
      return {
        data: [
          { occurred_at: '2026-12-01T10:00:00.000Z', metadata: { viewerHash: 'vh_1' } },
          { occurred_at: '2026-12-01T11:00:00.000Z', metadata: { viewerHash: 'vh_1' } },
          { occurred_at: '2026-12-02T10:00:00.000Z', metadata: { viewerHash: 'vh_2' } },
        ],
      };
    default:
      return { data: null };
  }
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  role = 'owner';
  workspacePlan = 'free';
  subscriptionRows = [];
  fake = makeFakeDb(replies);
  h.db = fake.db;
});

describe('billing service', () => {
  it('returns billing summary with limits and monthly usage for workspace members', async () => {
    role = 'viewer';
    const res = await getBillingSummary(USER, WS, {
      db: fake.db,
      env: {
        NOESIS_UPI_VPA: 'noesis@upi',
        NOESIS_UPI_PAYEE_NAME: 'Noesis',
      },
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.body.plan).toBe('free');
    expect(res.body.limits.maxDashboards).toBe(2);
    expect(res.body.usage.mav).toBe(18);
    expect(res.body.usage.cacheHitRate).toBeCloseTo(0.8);
    expect(res.body.upiConfigured).toBe(true);
  });

  it('honors active and grace subscriptions from noesis_subscriptions and drops expired to free', async () => {
    subscriptionRows = [
      {
        id: SUB_UUID,
        workspace_id: WS,
        product_slug: 'embed',
        plan: 'starter',
        target_plan: 'starter',
        status: 'grace',
        source: 'upi_manual',
        current_period_start: '2026-11-01T00:00:00.000Z',
        current_period_end: '2026-12-01T00:00:00.000Z',
        current_start: null,
        current_end: null,
        cancelled_at: null,
      },
    ];
    const graceRes = await getBillingSummary(USER, WS, { db: fake.db, env: {} });
    expect(graceRes.ok && graceRes.body.plan).toBe('starter');

    subscriptionRows[0]!.status = 'expired';
    workspacePlan = 'starter';
    const expRes = await getBillingSummary(USER, WS, { db: fake.db, env: {} });
    expect(expRes.ok && expRes.body.plan).toBe('free');
  });

  it('aggregates usage dashboard KPIs and QueryResult series', async () => {
    const res = await getUsageDashboard(USER, WS, 30, {
      db: fake.db,
      now: () => new Date('2026-12-07T12:00:00.000Z'),
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.body.kpis).toEqual({
      queries30d: 100,
      cacheHitPct: 80,
      p95LatencyMs: 42,
      mavMonth: 18,
    });
    expect(res.body.dailyQueries.rows.some((r) => r[0] === '2026-12-01' && r[1] === 100 && r[2] === 80)).toBe(true);
  });
});
