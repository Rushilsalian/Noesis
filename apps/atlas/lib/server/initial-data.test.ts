import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HpiSeries, MicromarketShapes, MicromarketSummary } from '@noesis/shared';
import type { AtlasDb } from './atlas-rpc';

type Result = { data: unknown; error: { code?: string } | null };

const rpcHandlers = new Map<string, () => Result>();
const tables = new Map<string, Result>();
const rpcCalls: string[] = [];

function chain(result: Result) {
  const q = {
    in: () => q,
    eq: () => q,
    order: () => q,
    then: <T>(res: (r: Result) => T) => Promise.resolve(result).then(res),
  };
  return q;
}

const fakeDb = {
  rpc: (fn: string) => {
    rpcCalls.push(fn);
    const h = rpcHandlers.get(fn);
    return Promise.resolve(h ? h() : { data: null, error: { code: 'XX000' } });
  },
  from: (table: string) => ({ select: () => chain(tables.get(table) ?? { data: [], error: null }) }),
} as unknown as AtlasDb;

vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => fakeDb }));
vi.mock('@noesis/db/server', () => ({ createServerSupabase: async () => ({}) }));

import { loadInitialAtlas } from './initial-data';

const WS = '11111111-1111-4111-8111-111111111111';
const MM1 = '22222222-2222-4222-8222-222222222222';
const USER = '44444444-4444-4444-8444-444444444444';
const RANGE = { from: '2025-01', to: '2026-12' };

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  rpcCalls.length = 0;
  rpcHandlers.clear();
  tables.clear();
  rpcHandlers.set('noesis_atlas_access', () => ({ data: 'ok', error: null }));
  rpcHandlers.set('noesis_rate_limit_hit', () => ({ data: [{ allowed: true, retry_after_s: 0 }], error: null }));
  rpcHandlers.set('noesis_atlas_micromarket_shapes', () => ({
    data: {
      type: 'FeatureCollection',
      boundaryVersion: 3,
      features: [
        {
          type: 'Feature',
          geometry: { type: 'MultiPolygon', coordinates: [[[[72.8, 19.0], [72.9, 19.0], [72.9, 19.1], [72.8, 19.0]]]] },
          properties: { id: MM1, slug: 'bandra', name: 'Bandra', district: 'Mumbai Suburban' },
        },
      ],
    },
    error: null,
  }));
  rpcHandlers.set('noesis_atlas_micromarket_summary', () => ({
    data: [
      { micromarket_id: MM1, projects_total: 10, projects_registered: 4, units_launched: 200, units_known_projects: 3, completions_due: 2, unmatched_count: 0, ambiguous_count: 0 },
      { micromarket_id: null, projects_total: 7, projects_registered: 0, units_launched: 0, units_known_projects: 0, completions_due: 0, unmatched_count: 5, ambiguous_count: 2 },
    ],
    error: null,
  }));
  tables.set('noesis_atlas_city_hpi', {
    data: [{ city: 'Mumbai', quarter_start: '2025-01-01', index_value: 101.5, base_period: '2010-11=100', published_label: 'RBI HPI' }],
    error: null,
  });
  tables.set('noesis_atlas_sources', {
    data: [
      { slug: 'osm', name: 'OSM', attribution: 'osm attr', last_ingested_at: '2026-12-01T10:00:00Z' },
      { slug: 'maharera', name: 'MahaRERA', attribution: 'mr attr', last_ingested_at: null },
      { slug: 'rbi_hpi', name: 'RBI', attribution: 'rbi attr', last_ingested_at: null },
    ],
    error: null,
  });
});

const dataCalls = (): string[] => rpcCalls.filter((f) => f !== 'noesis_atlas_access' && f !== 'noesis_rate_limit_hit');

describe('loadInitialAtlas (page-level access helper)', () => {
  it('returns contract-valid shapes, summary and hpi with meta.sources after the guard passes', async () => {
    const r = await loadInitialAtlas(USER, WS, RANGE, fakeDb);
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(MicromarketShapes.safeParse(r.data.shapes).success).toBe(true);
    expect(MicromarketSummary.safeParse(r.data.summary).success).toBe(true);
    expect(HpiSeries.safeParse(r.data.hpi).success).toBe(true);
    expect(r.data.shapes?.meta.sources.map((s) => s.slug)).toEqual(['osm']);
    expect(r.data.summary?.meta.sources.map((s) => s.slug)).toEqual(['maharera', 'osm']);
    expect(r.data.hpi?.meta.sources.map((s) => s.slug)).toEqual(['rbi_hpi']);
    expect(rpcCalls.filter((f) => f === 'noesis_rate_limit_hit')).toHaveLength(1);
  });

  it('non-member: not_enabled, a hit is consumed and no data is read', async () => {
    rpcHandlers.set('noesis_atlas_access', () => ({ data: 'not_member', error: null }));
    expect(await loadInitialAtlas(USER, WS, RANGE, fakeDb)).toEqual({ status: 'not_enabled' });
    expect(rpcCalls).toContain('noesis_rate_limit_hit');
    expect(dataCalls()).toHaveLength(0);
  });

  it('no plan: not_enabled and no data is read', async () => {
    rpcHandlers.set('noesis_atlas_access', () => ({ data: 'no_plan', error: null }));
    expect(await loadInitialAtlas(USER, WS, RANGE, fakeDb)).toEqual({ status: 'not_enabled' });
    expect(dataCalls()).toHaveLength(0);
  });

  it('rate limited or limiter failing (fail closed): unavailable, no data read, even for a member', async () => {
    rpcHandlers.set('noesis_rate_limit_hit', () => ({ data: [{ allowed: false, retry_after_s: 9 }], error: null }));
    expect(await loadInitialAtlas(USER, WS, RANGE, fakeDb)).toEqual({ status: 'unavailable' });
    rpcHandlers.set('noesis_rate_limit_hit', () => ({ data: null, error: { code: 'XX000' } }));
    expect(await loadInitialAtlas(USER, WS, RANGE, fakeDb)).toEqual({ status: 'unavailable' });
    expect(dataCalls()).toHaveLength(0);
  });

  it('access check failure: unavailable and no data read', async () => {
    rpcHandlers.set('noesis_atlas_access', () => ({ data: null, error: { code: 'XX000' } }));
    expect(await loadInitialAtlas(USER, WS, RANGE, fakeDb)).toEqual({ status: 'unavailable' });
    expect(dataCalls()).toHaveLength(0);
  });

  it('a failing part is null (client fetches it) without failing the others', async () => {
    tables.set('noesis_atlas_city_hpi', { data: null, error: { code: 'XX000' } });
    const r = await loadInitialAtlas(USER, WS, RANGE, fakeDb);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') {
      expect(r.data.hpi).toBeNull();
      expect(r.data.shapes).not.toBeNull();
      expect(r.data.summary).not.toBeNull();
    }
  });
});
