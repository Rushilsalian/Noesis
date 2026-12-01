import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { makeFakeService, type Call, type Reply } from '../../../../lib/server/lineage/test-fakes';

const h = vi.hoisted(() => ({ service: null as unknown }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.service }));

import { GET } from './route';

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
      if (c.op === 'delete') order.push(`row:${c.table}`);
      return {};
    };
    const res = await GET(req('Bearer super-secret-value'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ pendingReports: 1, deviceCodes: 2 });
    expect(order).toEqual(['object', 'row:noesis_lineage_reports', 'row:noesis_cli_device_codes']);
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
});
