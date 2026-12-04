import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => ({}) }));

import type { IngestDb } from './db';
import { IngestError } from './errors';
import { runOsmFeatureBatches } from './osm-runner';
import type { ApprovedSource } from './types';

const RUN = '22222222-2222-4222-8222-222222222222';
const SOURCE: ApprovedSource = {
  id: '11111111-1111-4111-8111-111111111111',
  slug: 'osm',
  name: 'OpenStreetMap',
  licence: 'ODbL 1.0',
  attribution: '© OpenStreetMap contributors',
  approvalNote: 'User decision',
  approvedOn: '2026-12-03',
  lastIngestedAt: null,
};

function fakeDb(upsertOut = { inserted: 1, updated: 0, unchanged: 0, rejected: 0, unmatched: 0 }) {
  const rpcCalls: { fn: string; args: Record<string, unknown> }[] = [];
  const db = {
    rpc: (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      if (fn === 'noesis_atlas_ingest_begin') return Promise.resolve({ data: RUN, error: null });
      if (fn === 'noesis_atlas_upsert_projects') return Promise.resolve({ data: [upsertOut], error: null });
      return Promise.resolve({ data: null, error: null });
    },
  } as unknown as IngestDb;
  return { db, rpcCalls };
}

async function* oneBatch(items: readonly unknown[]): AsyncIterable<readonly unknown[]> {
  yield items;
}

describe('runOsmFeatureBatches', () => {
  it('normalises valid elements, skips rejected ones, and finishes ok', async () => {
    const { db, rpcCalls } = fakeDb({ inserted: 1, updated: 0, unchanged: 0, rejected: 0, unmatched: 0 });
    const res = await runOsmFeatureBatches({
      db,
      source: SOURCE,
      trigger: 'backfill',
      batches: oneBatch([
        {
          type: 'way',
          id: 101,
          center: { lat: 19.05, lon: 72.85 },
          timestamp: '2025-07-01T00:00:00Z',
          tags: { building: 'apartments', name: 'Sea View' },
        },
        { bad: true },
      ]),
    });
    expect(res.status).toBe('ok');
    expect(res.counts).toMatchObject({ rowsSeen: 2, rowsInserted: 1, rowsRejected: 1 });
    const finish = rpcCalls.find((c) => c.fn === 'noesis_atlas_ingest_finish');
    expect(finish?.args.p_status).toBe('ok');
  });

  it('finishes with error (never blocked) if the batch iterator throws', async () => {
    const { db, rpcCalls } = fakeDb();
    async function* failing(): AsyncIterable<readonly unknown[]> {
      yield [];
      throw new IngestError('upstream_unavailable');
    }
    const res = await runOsmFeatureBatches({
      db,
      source: SOURCE,
      trigger: 'cron',
      batches: failing(),
    });
    expect(res.status).toBe('error');
    expect(res.errorCode).toBe('upstream_unavailable');
    const finish = rpcCalls.find((c) => c.fn === 'noesis_atlas_ingest_finish');
    expect(finish?.args.p_status).toBe('error');
  });
});

