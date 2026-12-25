import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { makeFakeService, type Call, type Reply } from '../test-fakes';

const h = vi.hoisted(() => ({ service: null as unknown }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.service }));

vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => null,
  authenticateCliSession: async () => null,
  createCliSession: async () => null,
}));

import { createLineageCleanupHandlers } from '.';
const { GET } = createLineageCleanupHandlers();

let replies: (c: Call) => Reply;
let fake: ReturnType<typeof makeFakeService>;
const req = (auth?: string) =>
  new Request('https://app.example.com/api/cron/lineage-cleanup', {
    headers: auth ? { authorization: auth } : {},
  });

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubEnv('CRON_SECRET', 'super-secret-value');
  replies = () => ({});
  fake = makeFakeService((c) => replies(c));
  h.service = fake.client;
  fake.storage.remove.mockResolvedValue({ data: [], error: null });
  fake.storage.list.mockResolvedValue({ data: [], error: null });
});
afterEach(() => vi.unstubAllEnvs());

describe('GET /api/cron/lineage-cleanup', () => {
  it('401 without or with a wrong secret, and no DB work', async () => {
    expect((await GET(req())).status).toBe(401);
    expect((await GET(req('Bearer wrong'))).status).toBe(401);
    expect((await GET(req('super-secret-value'))).status).toBe(401);
    expect(fake.calls).toHaveLength(0);
  });

  it('fails closed when CRON_SECRET is unset', async () => {
    vi.stubEnv('CRON_SECRET', '');
    expect((await GET(req('Bearer '))).status).toBe(401);
    expect((await GET(req('Bearer undefined'))).status).toBe(401);
  });

  it('deletes stale pending reports (object first) and old device codes, logs counts only', async () => {
    const order: string[] = [];
    fake.storage.remove.mockImplementation(async () => {
      order.push('object');
      return { data: [], error: null };
    });
    replies = (c) => {
      if (c.table === 'noesis_lineage_reports' && c.op === 'select')
        return { data: [{ id: 'r1', storage_path: 'reports/u/r1.json' }] };
      if (c.table === 'noesis_cli_device_codes' && c.op === 'select')
        return { data: [{ id: 'd1' }, { id: 'd2' }] };
      if (c.table === 'noesis_lineage_report_events' && c.op === 'select')
        return { data: [{ id: 'e1' }, { id: 'e2' }, { id: 'e3' }] };
      if (c.op === 'delete') order.push(`row:${c.table}`);
      return {};
    };
    const res = await GET(req('Bearer super-secret-value'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ pendingReports: 1, orphanObjects: 0, events: 3, deviceCodes: 2 });
    expect(order).toEqual([
      'object',
      'row:noesis_lineage_reports',
      'row:noesis_lineage_report_events',
      'row:noesis_cli_device_codes',
    ]);
    const ev = fake.calls.find((c) => c.table === 'noesis_lineage_report_events' && c.filters.some(([k]) => k === 'lt:created_at'));
    const cutoff = ev?.filters.find(([k]) => k === 'lt:created_at')?.[1] as string;
    const ageDays = (Date.now() - new Date(cutoff).getTime()) / 86_400_000;
    expect(ageDays).toBeGreaterThan(6.99);
    expect(ageDays).toBeLessThan(7.01);
    const sel = fake.calls.find((c) => c.table === 'noesis_lineage_reports' && c.op === 'select');
    expect(sel?.filters).toContainEqual(['eq:status', 'pending']);
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).not.toContain('reports/u/r1.json');
    expect(logged).not.toContain('super-secret-value');
  });

  it('keeps rows when object removal fails', async () => {
    fake.storage.remove.mockResolvedValue({ data: null, error: { message: 'x' } });
    replies = (c) =>
      c.table === 'noesis_lineage_reports' && c.op === 'select'
        ? { data: [{ id: 'r1', storage_path: 'p' }] }
        : {};
    const res = await GET(req('Bearer super-secret-value'));
    expect((await res.json()).pendingReports).toBe(0);
    expect(fake.ops('noesis_lineage_reports', 'delete')).toHaveLength(0);
  });

  it('sweeps orphan objects older than 3h that have no row, keeps young and known ones', async () => {
    const old = new Date(Date.now() - 4 * 3600_000).toISOString();
    const young = new Date(Date.now() - 1 * 3600_000).toISOString();
    const owner = '11111111-1111-4111-8111-111111111111';
    const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
    fake.storage.list.mockImplementation(async (path: string) =>
      path === 'reports'
        ? { data: [{ name: owner, id: null }], error: null }
        : {
            data: [
              { name: `${ID(1)}.json`, id: 'x', created_at: old }, // orphan
              { name: `${ID(2)}.json`, id: 'x', created_at: old }, // has a row
              { name: `${ID(3)}.json`, id: 'x', created_at: young }, // too young
              { name: 'notes.txt', id: 'x', created_at: old }, // not a report object
            ],
            error: null,
          },
    );
    replies = (c) =>
      c.table === 'noesis_lineage_reports' && c.op === 'select' && c.filters.some(([k]) => k === 'in:id')
        ? { data: [{ id: ID(2) }] }
        : {};
    const res = await GET(req('Bearer super-secret-value'));
    expect((await res.json()).orphanObjects).toBe(1);
    expect(fake.storage.list).toHaveBeenCalledWith('reports', expect.anything());
    expect(fake.storage.remove).toHaveBeenCalledWith([`reports/${owner}/${ID(1)}.json`]);
    const lookup = fake.calls.find((c) => c.filters.some(([k]) => k === 'in:id'));
    expect(lookup?.filters.find(([k]) => k === 'in:id')?.[1]).toEqual([ID(1), ID(2)]);
  });
});
