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
      if (fn === 'noesis_atlas_ingest_begin') {
        return Promise.resolve({ data: '33333333-3333-4333-8333-333333333333', error: null });
      }
      if (fn === 'noesis_atlas_upsert_projects') {
        return Promise.resolve({
          data: [{ inserted: 1, updated: 0, unchanged: 0, rejected: 0, unmatched: 0 }],
          error: null,
        });
      }
      return Promise.resolve({ data: null, error: null });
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
  slug: 'osm',
  name: 'OpenStreetMap',
  status: 'approved',
  licence: 'ODbL 1.0',
  attribution: '© OpenStreetMap contributors',
  approval_note: 'User decision',
  approved_on: '2026-12-03',
  paused_at: null,
  last_ingested_at: '2026-12-03T00:00:00Z',
};
const req = (auth?: string) => new Request('https://atlas.test/api/cron/atlas/osm', auth ? { headers: { authorization: auth } } : {});

beforeEach(() => {
  state.rpc = [];
  state.source = approved;
  vi.stubEnv('CRON_SECRET', SECRET);
  vi.restoreAllMocks();
});

describe('GET /api/cron/atlas/osm', () => {
  it('401 without or with a wrong secret, and touches nothing', async () => {
    for (const r of [req(), req('Bearer wrong'), req(`Bearer ${SECRET}x`)]) {
      const res = await GET(r);
      expect(res.status).toBe(401);
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
    expect(state.rpc).toHaveLength(0);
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

  it('upserts Overpass incremental elements across MMR and BLR and finishes ok', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              elements: [
                {
                  type: 'way',
                  id: 123,
                  center: { lat: 19.05, lon: 72.85 },
                  timestamp: '2026-12-04T01:00:00Z',
                  tags: { building: 'apartments', name: 'Harbour Tower' },
                },
              ],
            }),
            { status: 200 },
          ),
        ),
      ),
    );
    const res = await GET(req(`Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ ok: true, status: 'ok', counts: { rowsSeen: 2, rowsInserted: 1, rowsRejected: 1 } });
  });

  it('records upstream_unavailable as error (never blocked) when Overpass returns 502', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(new Response('Bad Gateway', { status: 502 }))));
    const res = await GET(req(`Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ ok: false, status: 'error', errorCode: 'upstream_unavailable' });
    const finish = state.rpc.find((c) => c.fn === 'noesis_atlas_ingest_finish');
    expect(finish?.args.p_status).toBe('error');
  });
});

