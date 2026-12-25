import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHART,
  DASHBOARD,
  DATASET,
  USER,
  WS,
  chartRow,
  dashboardRow,
  datasetRow,
  datasourceRow,
  makeFakeDb,
  type Call,
} from '../embed/test-fakes';

const h = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.db }));

import { createDashboard } from '../embed/dashboards';
import { rowToChart } from '../embed/mappers';
import { getEmbedDashboard } from '../embed-public/dashboard';
import { mintToken } from '../embed-public/mint';
import { resetRateLimits } from '../lineage/rate-limit';
import { setLimitStore } from '../rate-limit';
import { createMemoryStore } from '../rate-limit/memory-store';
import { hashEmbedViewer } from './limits';

const AKID = '77777777-7777-4777-8777-777777777777';

let workspacePlan: string;
let dashboardCount: number;
let mavCount: number;
let hasSeenViewer: boolean;
let fake: ReturnType<typeof makeFakeDb>;

const spec = {
  id: DASHBOARD,
  workspaceId: WS,
  name: 'Sales',
  slug: 'sales',
  status: 'published' as const,
  version: 4,
  publishedAt: '2026-12-02T00:00:00.000Z',
  filters: [],
  charts: [rowToChart(chartRow())],
};

function setupFake() {
  return makeFakeDb((c: Call) => {
    switch (c.table) {
      case 'noesis_workspace_members':
        return { data: { role: 'owner' } };
      case 'noesis_workspaces':
        return { data: { plan: workspacePlan } };
      case 'noesis_dashboards':
        if (c.op === 'select' && !c.filters.some(([k]) => k === 'eq:id')) {
          return { data: null, count: dashboardCount };
        }
        return { data: { ...dashboardRow(), status: 'published', published_spec: spec } };
      case 'noesis_datasets':
        return { data: [datasetRow()] };
      case 'noesis_datasources':
        return { data: datasourceRow() };
      case 'noesis_has_month_viewer':
        return { data: hasSeenViewer };
      case 'noesis_usage_month_summary':
        return {
          data: [{ dashboards_count: dashboardCount, mav_count: mavCount, queries_count: 0, cache_hits: 0 }],
        };
      default:
        return { data: null };
    }
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NOESIS_TENANT_HASH_SECRET', 'h'.repeat(32));
  resetRateLimits();
  setLimitStore(createMemoryStore());
  workspacePlan = 'free';
  dashboardCount = 0;
  mavCount = 0;
  hasSeenViewer = false;
  fake = setupFake();
  h.db = fake.db;
});

describe('plan limits & embed branding', () => {
  it('blocks createDashboard with plan_limit_exceeded at free plan maxDashboards and allows after upgrade', async () => {
    dashboardCount = 2; // free plan maxDashboards = 2
    const blocked = await createDashboard(USER, { workspaceId: WS, name: 'Third' });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.code).toBe('plan_limit_exceeded');

    workspacePlan = 'starter';
    const created = await createDashboard(USER, { workspaceId: WS, name: 'Third' });
    expect(created.ok).toBe(true);
  });

  it('blocks new monthly viewers at plan maxMav, allows returning monthly viewers, and records viewerHash', async () => {
    const secret = Buffer.alloc(32, 7);
    const keys = { current: { kid: 'v3', secret }, byKid: new Map([['v3', secret]]) };
    mavCount = 50; // free maxMav = 50
    hasSeenViewer = false;

    const blocked = await mintToken(
      { apiKeyId: AKID, workspaceId: WS },
      { dashboardId: DASHBOARD, tenantValue: 'acme', userId: 'u_new' },
      { db: fake.db, keys, requestId: 'req-1' },
    );
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.code).toBe('plan_limit_exceeded');

    hasSeenViewer = true;
    const returning = await mintToken(
      { apiKeyId: AKID, workspaceId: WS },
      { dashboardId: DASHBOARD, tenantValue: 'acme', userId: 'u_existing' },
      { db: fake.db, keys, requestId: 'req-2' },
    );
    expect(returning.ok).toBe(true);

    hasSeenViewer = false;
    mavCount = 10;
    const fresh = await mintToken(
      { apiKeyId: AKID, workspaceId: WS },
      { dashboardId: DASHBOARD, tenantValue: 'acme', userId: 'u_fresh' },
      { db: fake.db, keys, requestId: 'req-3' },
    );
    expect(fresh.ok).toBe(true);
    const usageInserts = fake.calls.filter((c) => c.table === 'noesis_usage_events' && c.op === 'insert');
    expect(usageInserts.length).toBeGreaterThanOrEqual(1);
    const expectedHash = hashEmbedViewer(WS, 'acme', 'u_fresh');
    expect(JSON.stringify(usageInserts)).toContain(expectedHash);
    expect(JSON.stringify(usageInserts)).not.toContain('u_fresh');
  });

  it('sets showBranding based on plan.hideBranding', async () => {
    const parsedSpec = { ...spec, charts: [] };

    const baseClaims = {
      v: 1 as const,
      iss: 'https://noesis.test',
      aud: DASHBOARD,
      sub: 'anon',
      ws: WS,
      akid: AKID,
      tenant_value: 'acme',
      allowed_filters: [],
      iat: 1,
      nbf: 1,
      exp: 9999999999,
      jti: 'jti-1',
    };

    workspacePlan = 'free';
    const freeDash = await getEmbedDashboard(fake.db, parsedSpec, 4, baseClaims);
    expect(freeDash.ok && freeDash.body.showBranding).toBe(true);

    workspacePlan = 'starter';
    const paidDash = await getEmbedDashboard(fake.db, parsedSpec, 4, baseClaims);
    expect(paidDash.ok && paidDash.body.showBranding).toBe(false);
  });
});

void CHART;
void DATASET;

describe('getWorkspacePlan query (security review L1)', () => {
  it('filters Lineage subscriptions in the query, before the row limit', async () => {
    const { getWorkspacePlan } = await import('./limits');
    const local = makeFakeDb((call: Call) =>
      call.table === 'noesis_subscriptions'
        ? { data: [{ plan: 'growth', target_plan: null, status: 'active', product_slug: 'embed' }] }
        : { data: { plan: 'free' } },
    );
    const plan = await getWorkspacePlan(local.db, WS);
    const subsCall = local.calls.find((c) => c.table === 'noesis_subscriptions');
    expect(subsCall?.filters).toContainEqual(['neq:product_slug', 'lineage']);
    expect(plan.slug).toBe('growth');
  });
});
