import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHART,
  DATASET,
  USER,
  chartSpecJson,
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
import { PATCH } from './[id]/route';
import { GET as TENANTS } from './[id]/tenants/route';

let role: string | null;
let replies: (c: Call) => Reply;
let fake: ReturnType<typeof makeFakeDb>;

const json = (url: string, method: string, body?: unknown) =>
  new Request(`https://app.example.com${url}`, {
    method,
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const ctx = () => ({ params: Promise.resolve({ id: DATASET }) });
const patch = (body: unknown) => PATCH(json(`/api/v1/datasets/${DATASET}`, 'PATCH', body), ctx());

const base = (c: Call): Reply | null => {
  if (c.table === 'noesis_workspace_members') return { data: role ? { role } : null };
  if (c.table === 'noesis_datasources') return { data: datasourceRow() };
  return null;
};

beforeEach(() => {
  vi.clearAllMocks();
  resetRateLimits();
  configureEmbedEngine({
    getConnector: async () => ({
      dialect: 'postgres',
      execute: async () => ({ columns: ['tenant'], rows: [['acme'], [7]], truncated: false }),
    }),
    verifySource: () => Promise.resolve({ ok: true }),
  });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  role = 'editor';
  replies = (c) => base(c) ?? (c.table === 'noesis_datasets' ? { data: datasetRow() } : { data: [] });
  fake = makeFakeDb((c) => replies(c));
  h.db = fake.db;
});

describe('PATCH version handling', () => {
  it('a name-only edit advances version and stays guarded on the old one', async () => {
    expect((await patch({ version: 2, name: 'Renamed' })).status).toBe(200);
    const upd = fake.calls.find((c) => c.op === 'update')!;
    expect(upd.values).toMatchObject({ name: 'Renamed', version: 3 });
    expect(upd.filters).toContainEqual(['eq:version', 2]);
  });

  it('embeddable-only and TTL-only edits advance version too', async () => {
    await patch({ version: 2, cacheTtlSeconds: 30 });
    await patch({ version: 2, embeddable: false });
    const upds = fake.calls.filter((c) => c.op === 'update');
    expect(upds).toHaveLength(2);
    for (const u of upds) expect(u.values).toMatchObject({ version: 3 });
  });

  it('two name-only PATCHes with the same version: one wins, the other is a 409', async () => {
    let current = 2;
    replies = (c) => {
      const b = base(c);
      if (b) return b;
      if (c.table === 'noesis_datasets' && c.op === 'update') {
        const guard = c.filters.find(([k]) => k === 'eq:version')?.[1];
        if (guard !== current) return { data: null };
        current = (c.values as { version: number }).version;
        return { data: datasetRow({ ...(c.values as object), version: current }) };
      }
      return c.table === 'noesis_datasets' ? { data: datasetRow() } : { data: [] };
    };
    const statuses = (await Promise.all([patch({ version: 2, name: 'A' }), patch({ version: 2, name: 'B' })]))
      .map((r) => r.status)
      .sort();
    expect(statuses).toEqual([200, 409]);
  });

  it('re-validates every chart query against the new dataset (in_use with details)', async () => {
    replies = (c) =>
      base(c) ??
      (c.table === 'noesis_charts'
        ? { data: [{ id: CHART, query_spec: { ...chartSpecJson, measures: ['orders', 'ghost'] } }] }
        : c.table === 'noesis_datasets'
          ? { data: datasetRow() }
          : { data: [] });
    const res = await patch({
      version: 2,
      measures: [{ name: 'orders', label: 'Orders', agg: 'count', column: null }],
    });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe('in_use');
    expect(body.error.details.some((d: { path: string }) => d.path.startsWith(`charts.${CHART}`))).toBe(true);
  });

  it('an unreadable stored chart query blocks the edit instead of being skipped', async () => {
    replies = (c) =>
      base(c) ??
      (c.table === 'noesis_charts'
        ? { data: [{ id: CHART, query_spec: { nonsense: true } }] }
        : c.table === 'noesis_datasets'
          ? { data: datasetRow() }
          : { data: [] });
    expect((await patch({ version: 2, dimensions: [] })).status).toBe(409);
    expect(fake.calls.filter((c) => c.op === 'update')).toHaveLength(0);
  });

  it('dashboard filters targeting a removed dimension block the edit', async () => {
    replies = (c) =>
      base(c) ??
      (c.table === 'noesis_dashboards'
        ? {
            data: [
              {
                id: '55555555-5555-4555-8555-555555555555',
                filters: [
                  { id: 'f', label: 'F', control: 'select', targets: [{ datasetId: DATASET, field: 'region' }] },
                ],
              },
            ],
          }
        : c.table === 'noesis_datasets'
          ? { data: datasetRow() }
          : { data: [] });
    const res = await patch({ version: 2, dimensions: [] });
    expect(res.status).toBe(409);
    expect((await res.json()).error.details[0].path).toMatch(/^dashboards\./);
  });

  it('a database error while reading usage is a 500, not a pass', async () => {
    replies = (c) =>
      base(c) ??
      (c.table === 'noesis_charts'
        ? { error: { code: 'XX000' } }
        : c.table === 'noesis_datasets'
          ? { data: datasetRow() }
          : { data: [] });
    expect((await patch({ version: 2, dimensions: [] })).status).toBe(500);
  });
});

describe('GET /api/v1/datasets/:id/tenants', () => {
  const get = () => TENANTS(json(`/api/v1/datasets/${DATASET}/tenants`, 'GET'), ctx());

  it('returns the distinct tenant values for editors', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ values: ['acme', 7] });
  });

  it('viewers get 403 and non-members 404', async () => {
    role = 'viewer';
    expect((await get()).status).toBe(403);
    role = null;
    expect((await get()).status).toBe(404);
  });

  it('a membership lookup error is a 500, never "not a member"', async () => {
    replies = (c) =>
      c.table === 'noesis_workspace_members'
        ? { error: { code: 'XX000' } }
        : c.table === 'noesis_datasets'
          ? { data: datasetRow() }
          : { data: [] };
    expect((await get()).status).toBe(500);
  });

  it('is rate limited per user', async () => {
    let last = 0;
    for (let i = 0; i < 61; i += 1) last = (await get()).status;
    expect(last).toBe(429);
  });
});

beforeEach(() => setLimitStore(createMemoryStore()));
