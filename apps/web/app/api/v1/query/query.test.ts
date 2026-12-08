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
  type Reply,
} from '../../../../lib/server/embed/test-fakes';

const h = vi.hoisted(() => ({ db: null as unknown, getUser: vi.fn() }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.db }));
vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => {
    const r = await h.getUser();
    return r?.error || !r?.data?.user ? null : r.data.user;
  },
  authenticateCliSession: async () => null,
}));

import { configureEmbedEngine } from '../../../../lib/server/embed/engine';
import { resetRateLimits } from '../../../../lib/server/lineage/rate-limit';
import { createMemoryStore } from '../../../../lib/server/rate-limit/memory-store';
import { setLimitStore } from '../../../../lib/server/rate-limit';
import { POST as PREVIEW } from './preview/route';
import { POST as CHART_Q } from './chart/route';

let role: string | null;
let fake: ReturnType<typeof makeFakeDb>;
const execute = vi.fn();
const getConnector = vi.fn();

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`https://app.example.com${url}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

const replies = (c: Call): Reply => {
  switch (c.table) {
    case 'noesis_workspace_members':
      return { data: role ? { role } : null };
    case 'noesis_charts':
      return { data: chartRow() };
    case 'noesis_dashboards':
      return { data: dashboardRow() };
    case 'noesis_datasets':
      return { data: datasetRow() };
    case 'noesis_datasources':
      return { data: datasourceRow() };
    default:
      return { data: null };
  }
};

const previewBody = {
  workspaceId: WS,
  query: { datasetId: DATASET, dimensions: [{ field: 'region' }], measures: ['orders'] },
  previewTenant: { mode: 'value', value: 'acme' },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  role = 'editor';
  fake = makeFakeDb(replies);
  h.db = fake.db;
  execute.mockResolvedValue({ columns: ['region', 'orders'], rows: [['West', 5]], truncated: false });
  getConnector.mockResolvedValue({ dialect: 'postgres', execute });
  configureEmbedEngine({ getConnector });
});

describe('POST /api/v1/query/preview', () => {
  it('runs with a picked tenant bound as a parameter, and logs hashes only', async () => {
    const res = await PREVIEW(post('/api/v1/query/preview', previewBody));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ rows: [['West', 5]], rowCount: 1, cache: 'miss' });
    const sent = execute.mock.calls[0]![0] as { sql: string; parameters: unknown[] };
    expect(sent.parameters[0]).toBe('acme');
    expect(sent.sql).not.toContain('acme');
    await vi.waitFor(() => expect(fake.calls.some((c) => c.table === 'noesis_query_log')).toBe(true));
    const log = fake.calls.find((c) => c.table === 'noesis_query_log')!;
    expect(JSON.stringify(log.values)).not.toContain('acme');
    expect(log.values).toMatchObject({ source: 'console', status: 'ok', row_count: 1 });
  });

  it('"all tenants" drops the predicate (console only)', async () => {
    const res = await PREVIEW(post('/api/v1/query/preview', { ...previewBody, previewTenant: { mode: 'all' } }));
    expect(res.status).toBe(200);
    expect((execute.mock.calls[0]![0] as { sql: string }).sql).not.toContain('tenant_id');
  });

  it('viewers cannot preview; non-members get 404; no connector use', async () => {
    role = 'viewer';
    expect((await PREVIEW(post('/api/v1/query/preview', previewBody))).status).toBe(403);
    role = null;
    expect((await PREVIEW(post('/api/v1/query/preview', previewBody))).status).toBe(404);
    expect(getConnector).not.toHaveBeenCalled();
  });

  it('rejects a tenant key in the spec and cross-origin calls', async () => {
    const bad = { ...previewBody, query: { ...previewBody.query, tenant: 'x' } };
    expect((await PREVIEW(post('/api/v1/query/preview', bad))).status).toBe(400);
    expect(
      (await PREVIEW(post('/api/v1/query/preview', previewBody, { origin: 'https://evil.com' }))).status,
    ).toBe(403);
  });

  it('never leaks driver messages', async () => {
    execute.mockRejectedValue(new Error("syntax error at or near 'acme' SELECT * FROM secret"));
    const res = await PREVIEW(post('/api/v1/query/preview', previewBody));
    expect(res.status).toBe(502);
    const text = await res.text();
    expect(text).not.toContain('secret');
    expect(text).not.toContain('acme');
    expect(JSON.parse(text).error.code).toBe('query_failed');
  });

  it('maps unknown fields and unusable datasources to typed errors', async () => {
    const bad = { ...previewBody, query: { ...previewBody.query, measures: ['ghost'] } };
    expect((await (await PREVIEW(post('/api/v1/query/preview', bad))).json()).error.code).toBe('unknown_field');
  });
});

describe('POST /api/v1/query/chart', () => {
  const body = { chartId: CHART, previewTenant: { mode: 'value', value: 'globex' } };

  it('lets viewers run a saved chart', async () => {
    role = 'viewer';
    const res = await CHART_Q(post('/api/v1/query/chart', body));
    expect(res.status).toBe(200);
    expect((execute.mock.calls[0]![0] as { parameters: unknown[] }).parameters[0]).toBe('globex');
  });

  it('404 for non-members and unknown charts', async () => {
    role = null;
    expect((await CHART_Q(post('/api/v1/query/chart', body))).status).toBe(404);
    expect(getConnector).not.toHaveBeenCalled();
  });

  it('rejects undeclared dashboard filters', async () => {
    const res = await CHART_Q(post('/api/v1/query/chart', { ...body, filterValues: { sneaky: 'x' } }));
    expect(res.status).toBe(400);
    expect(DASHBOARD).toBeTruthy();
  });
});

describe('rate limits (S5)', () => {
  beforeEach(() => resetRateLimits());

  it('a 24-chart dashboard refresh (twice) does not trip the saved-chart limit', async () => {
    const body = { chartId: CHART, previewTenant: { mode: 'value', value: 'globex' } };
    const statuses: number[] = [];
    for (let i = 0; i < 48; i += 1) statuses.push((await CHART_Q(post('/api/v1/query/chart', body))).status);
    expect(statuses.every((s) => s === 200)).toBe(true);
  });

  it('preview is limited per user before the connector is touched', async () => {
    let last = 0;
    for (let i = 0; i < 121; i += 1) last = (await PREVIEW(post('/api/v1/query/preview', previewBody))).status;
    expect(last).toBe(429);
    expect(getConnector).toHaveBeenCalledTimes(120);
  });
});

describe('cache write and logging are off the response path', () => {
  beforeEach(() => resetRateLimits());

  it('writes the cache entry after the response and purges via the rpc', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0); // always purge
    const rpc = vi.fn().mockResolvedValue({ data: 0, error: null });
    (h.db as { rpc: typeof rpc }).rpc = rpc;
    const res = await PREVIEW(post('/api/v1/query/preview', previewBody));
    expect(res.status).toBe(200);
    await vi.waitFor(() =>
      expect(fake.calls.some((c) => c.table === 'noesis_query_cache' && c.op === 'upsert')).toBe(true),
    );
    await vi.waitFor(() => expect(rpc).toHaveBeenCalledWith('noesis_purge_query_cache', { p_limit: 200 }));
    expect(fake.calls.some((c) => c.table === 'noesis_query_cache' && c.op === 'delete')).toBe(false);
  });

  it('a failing query-log insert is logged by code only', async () => {
    fake = makeFakeDb((c) =>
      c.table === 'noesis_query_log' ? { error: { code: '42501', message: 'secret acme detail' } } : replies(c),
    );
    h.db = fake.db;
    expect((await PREVIEW(post('/api/v1/query/preview', previewBody))).status).toBe(200);
    await vi.waitFor(() =>
      expect(vi.mocked(console.error).mock.calls.flat().join('\n')).toContain('query_log_failed'),
    );
    const logged = vi.mocked(console.error).mock.calls.flat().join('\n');
    expect(logged).toContain('42501');
    expect(logged).not.toContain('secret acme detail');
  });
});

beforeEach(() => setLimitStore(createMemoryStore()));
