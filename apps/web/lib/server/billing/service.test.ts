import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFakeDb, USER, WS, type Call, type Reply } from '../embed/test-fakes';

const h = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.db }));

import { POST as WEBHOOK_POST } from '../../../app/api/webhooks/razorpay/route';
import {
  applyRazorpayWebhookEvent,
  cancelBillingSubscription,
  createBillingCheckout,
  getBillingSummary,
  getWorkspaceUsageDashboard,
} from './service';

const SUB_UUID = '99999999-9999-4999-8999-999999999999';
const WEBHOOK_SECRET = 'whsec_test_1234567890';

let role: string | null;
let workspacePlan: string;
let subscriptionRow: Record<string, unknown> | null;
let rpcDuplicate: boolean;
let fake: ReturnType<typeof makeFakeDb>;

const replies = (c: Call): Reply => {
  switch (c.table) {
    case 'noesis_workspace_members':
      return { data: role ? { role } : null };
    case 'noesis_workspaces':
      return { data: { plan: workspacePlan } };
    case 'noesis_subscriptions':
      return { data: subscriptionRow };
    case 'noesis_usage_month_summary':
      return { data: [{ dashboards_count: 2, mav_count: 18, queries_count: 250, cache_hits: 200 }] };
    case 'noesis_query_log_daily':
      return { data: [{ day: '2026-12-01', query_count: 100, cache_hits: 80, latency_p95_ms: 42 }] };
    case 'noesis_usage_events':
      return {
        data: [
          { occurred_at: '2026-12-01T10:00:00.000Z', metadata: { viewerHash: 'vh_1' } },
          { occurred_at: '2026-12-01T11:00:00.000Z', metadata: { viewerHash: 'vh_1' } },
          { occurred_at: '2026-12-02T10:00:00.000Z', metadata: { viewerHash: 'vh_2' } },
        ],
      };
    case 'noesis_apply_razorpay_event':
      return {
        data: [
          {
            duplicate: rpcDuplicate,
            applied: !rpcDuplicate,
            workspace_id: WS,
            new_plan: 'starter',
          },
        ],
      };
    default:
      return { data: null };
  }
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  role = 'owner';
  workspacePlan = 'free';
  subscriptionRow = null;
  rpcDuplicate = false;
  fake = makeFakeDb(replies);
  h.db = fake.db;
});

describe('billing service', () => {
  it('returns billing summary with limits and monthly usage for workspace members', async () => {
    role = 'viewer';
    const res = await getBillingSummary(USER, WS, { db: fake.db });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.body.plan).toBe('free');
    expect(res.body.limits.maxDashboards).toBe(2);
    expect(res.body.usage.mav).toBe(18);
    expect(res.body.usage.cacheHitRate).toBeCloseTo(0.8);
  });

  it('rejects checkout for non-admin members and returns 503 billing_unconfigured when env vars missing', async () => {
    role = 'editor';
    const forbidden = await createBillingCheckout(USER, { workspaceId: WS, plan: 'starter' }, { db: fake.db });
    expect(forbidden.ok).toBe(false);
    if (!forbidden.ok) expect(forbidden.code).toBe('forbidden');

    role = 'admin';
    vi.stubEnv('RAZORPAY_KEY_ID', '');
    const unconf = await createBillingCheckout(USER, { workspaceId: WS, plan: 'starter' }, { db: fake.db });
    expect(unconf.ok).toBe(false);
    if (!unconf.ok) expect(unconf.code).toBe('billing_unconfigured');
  });

  it('creates Razorpay checkout subscription when configured and persists sub row', async () => {
    vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_test_key');
    vi.stubEnv('RAZORPAY_KEY_SECRET', 'rzp_test_secret');
    vi.stubEnv('RAZORPAY_PLAN_STARTER_ID', 'plan_starter_test');

    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ id: 'sub_rzp_1', short_url: 'https://rzp.io/i/sub_1', status: 'created' }), {
        status: 200,
      }),
    );

    const res = await createBillingCheckout(
      USER,
      { workspaceId: WS, plan: 'starter' },
      { db: fake.db, fetch: mockFetch },
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.status).toBe(201);
    expect(res.body.subscriptionId).toBe('sub_rzp_1');
    const inserts = fake.calls.filter((c) => c.table === 'noesis_subscriptions' && c.op === 'insert');
    expect(inserts).toHaveLength(1);
    expect(inserts[0]?.values).toMatchObject({ target_plan: 'starter', razorpay_subscription_id: 'sub_rzp_1' });
  });

  it('cancels subscription via Razorpay API and updates cancelled_at', async () => {
    vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_test_key');
    vi.stubEnv('RAZORPAY_KEY_SECRET', 'rzp_test_secret');
    vi.stubEnv('RAZORPAY_PLAN_STARTER_ID', 'plan_starter_test');
    subscriptionRow = {
      id: SUB_UUID,
      razorpay_subscription_id: 'sub_rzp_1',
      status: 'active',
      target_plan: 'starter',
      current_start: null,
      current_end: null,
      cancelled_at: null,
    };

    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ id: 'sub_rzp_1', status: 'active', current_end: 1800000000 }), { status: 200 }),
    );
    const res = await cancelBillingSubscription(USER, { workspaceId: WS }, { db: fake.db, fetch: mockFetch });
    expect(res.ok).toBe(true);
    const updates = fake.calls.filter((c) => c.table === 'noesis_subscriptions' && c.op === 'update');
    expect(updates).toHaveLength(1);
  });

  it('aggregates usage dashboard KPIs and QueryResult series', async () => {
    const res = await getWorkspaceUsageDashboard(USER, WS, 30, { db: fake.db });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.body.kpis).toEqual({
      queries30d: 100,
      cacheHitPct: 80,
      p95LatencyMs: 42,
      mavMonth: 18,
    });
    expect(res.body.dailyQueries.rows).toEqual([['2026-12-01', 100, 80]]);
    expect(res.body.dailyMav.rows).toEqual([
      ['2026-12-01', 1],
      ['2026-12-02', 1],
    ]);
  });

  it('passes valid HMAC webhooks to noesis_apply_razorpay_event and rejects invalid signatures', async () => {
    vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', WEBHOOK_SECRET);
    const payloadObj = {
      event: 'subscription.activated',
      payload: {
        subscription: {
          entity: { id: 'sub_rzp_1', status: 'active', current_start: 1764800000, current_end: 1767400000 },
        },
      },
    };
    const rawBody = JSON.stringify(payloadObj);
    const sig = createHmac('sha256', WEBHOOK_SECRET).update(rawBody, 'utf8').digest('hex');

    const badRes = await WEBHOOK_POST(
      new Request('https://app.example.com/api/webhooks/razorpay', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-razorpay-signature': '0'.repeat(64) },
        body: rawBody,
      }),
    );
    expect(badRes.status).toBe(401);

    const okRes = await WEBHOOK_POST(
      new Request('https://app.example.com/api/webhooks/razorpay', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-razorpay-signature': sig,
          'x-razorpay-event-id': 'evt_1',
        },
        body: rawBody,
      }),
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toMatchObject({ applied: true, duplicate: false, newPlan: 'starter' });

    rpcDuplicate = true;
    const dup = await applyRazorpayWebhookEvent({ eventId: 'evt_1', rawBody, payload: payloadObj }, { db: fake.db });
    expect(dup.ok && dup.body.duplicate).toBe(true);
  });
});
