import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const state = vi.hoisted(() => ({
  source: null as Record<string, unknown> | null,
  rpc: [] as { fn: string; args: Record<string, unknown> }[],
}));

vi.mock('@noesis/db/service', () => ({
  createServiceSupabase: () => ({
    rpc: (fn: string, args: Record<string, unknown>) => {
      state.rpc.push({ fn, args });
      return Promise.resolve({ data: fn === 'noesis_atlas_ingest_begin' ? '33333333-3333-4333-8333-333333333333' : null, error: null });
    },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: state.source, error: null }) }) }),
    }),
  }),
}));

import { GET } from './route';

const SECRET = 'cron-secret-for-tests-0123456789';
const approved = {
  id: '11111111-1111-4111-8111-111111111111',
  slug: 'maharera',
  name: 'MahaRERA',
  status: 'approved',
  licence: 'terms',
  attribution: 'a',
  approval_note: 'User decision 2026-12-03 (task 4.1)',
  approved_on: '2026-12-03',
  paused_at: null,
  last_ingested_at: null,
};
const req = (auth?: string) => new Request('https://atlas.test/api/cron/atlas/maharera', auth ? { headers: { authorization: auth } } : {});

beforeEach(() => {
  state.rpc = [];
  state.source = approved;
  vi.stubEnv('CRON_SECRET', SECRET);
});

describe('GET /api/cron/atlas/maharera', () => {
  it('401 without or with a wrong secret, and touches nothing', async () => {
    for (const r of [req(), req('Bearer wrong'), req(`Bearer ${SECRET}x`)]) {
      const res = await GET(r);
      expect(res.status).toBe(401);
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
    expect(state.rpc).toHaveLength(0);
  });

  it('401 when CRON_SECRET is unset', async () => {
    vi.stubEnv('CRON_SECRET', '');
    expect((await GET(req('Bearer '))).status).toBe(401);
  });

  it('with the disabled fetcher: refuses before beginning a run (no run, no pause)', async () => {
    const res = await GET(req(`Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ ok: false, status: 'refused', errorCode: 'source_access_not_confirmed' });
    expect(state.rpc.map((c) => c.fn)).toEqual([]);
  });

  it('refuses (200, no run) when the source is paused or not approved', async () => {
    state.source = { ...approved, paused_at: '2026-12-04T00:00:00Z' };
    const paused = (await (await GET(req(`Bearer ${SECRET}`))).json()) as Record<string, unknown>;
    expect(paused).toMatchObject({ status: 'refused', errorCode: 'source_paused' });
    state.source = { ...approved, status: 'blocked' };
    const blocked = (await (await GET(req(`Bearer ${SECRET}`))).json()) as Record<string, unknown>;
    expect(blocked).toMatchObject({ status: 'refused', errorCode: 'source_not_approved' });
    expect(state.rpc).toHaveLength(0);
  });
});
