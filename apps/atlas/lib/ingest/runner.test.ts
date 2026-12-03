import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => ({}) }));

import { initialCursor, type MaharaCursor } from './cursor';
import type { IngestDb } from './db';
import { IngestError } from './errors';
import { decideStatus, runMaharera, type BatchFetcher } from './runner';
import { emptyCounts, type ApprovedSource } from './types';

const RUN = '22222222-2222-4222-8222-222222222222';
const SOURCE: ApprovedSource = {
  id: '11111111-1111-4111-8111-111111111111',
  slug: 'maharera',
  name: 'MahaRERA',
  licence: 'x',
  attribution: 'a',
  approvalNote: null,
  approvedOn: '2026-12-03',
  lastIngestedAt: null,
};

function fakeDb(upsertOut = { inserted: 1, updated: 0, unchanged: 0, rejected: 0, unmatched: 1 }) {
  const rpcCalls: { fn: string; args: Record<string, unknown> }[] = [];
  const db = {
    rpc: (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      if (fn === 'noesis_atlas_ingest_begin') return Promise.resolve({ data: RUN, error: null });
      if (fn === 'noesis_atlas_upsert_projects') return Promise.resolve({ data: [upsertOut], error: null });
      return Promise.resolve({ data: null, error: null });
    },
    from: () => {
      throw new Error('unexpected table access');
    },
  } as unknown as IngestDb;
  return { db, rpcCalls };
}

const fetcher = { get: vi.fn(), requests: 0 };
const ctx = { source: { approvalNote: null }, fetcher };
const row = {
  registrationNo: 'P51800000001',
  projectName: 'Fixture One',
  promoterType: 'Company',
  promoterName: 'Example Pvt Ltd',
  district: 'Thane',
  registrationDate: '2024-05-01',
};

describe('runMaharera', () => {
  it('with the shipped (disabled) fetcher: refuses before beginning a run (no run, no pause)', async () => {
    const { db, rpcCalls } = fakeDb();
    await expect(
      runMaharera({
        db,
        source: SOURCE,
        trigger: 'cron',
        startCursor: initialCursor('2026-12-01'),
        fetchContext: ctx,
        budgetMs: 45_000,
      }),
    ).rejects.toMatchObject({ code: 'source_access_not_confirmed' });
    expect(rpcCalls).toEqual([]);
    expect(fetcher.get).not.toHaveBeenCalled();
  });

  it('our own gates end a run as error, never blocked', async () => {
    const { db, rpcCalls } = fakeDb();
    const res = await runMaharera({
      db,
      source: SOURCE,
      trigger: 'cron',
      startCursor: initialCursor('2026-12-01'),
      fetchContext: ctx,
      budgetMs: 45_000,
      preflight: () => Promise.resolve(),
      accessGate: () => undefined,
      fetchBatch: () => Promise.reject(new IngestError('source_endpoint_unverified')),
    });
    expect(res).toMatchObject({ status: 'error', errorCode: 'source_endpoint_unverified' });
    expect(rpcCalls[1]?.args).toMatchObject({ p_status: 'error' });
    expect(new IngestError('source_access_not_confirmed').blocking).toBe(false);
    expect(new IngestError('http_blocked').blocking).toBe(true);
  });

  it('processes batches with an injected fetcher, rejects bad rows, finishes ok', async () => {
    const { db, rpcCalls } = fakeDb();
    const c0 = initialCursor('2024-01-01');
    const fetchBatch: BatchFetcher = (cursor): Promise<{ rows: unknown[]; nextCursor: MaharaCursor; done: boolean }> =>
      Promise.resolve({ rows: [...Array.from({ length: 9 }, (_, i) => ({ ...row, registrationNo: `P5180000000${i}` })), { bad: true }], nextCursor: { ...cursor, page: 1, done: true }, done: true });
    const res = await runMaharera({
      db,
      source: SOURCE,
      trigger: 'backfill',
      startCursor: c0,
      fetchContext: ctx,
      budgetMs: 45_000,
      fetchBatch,
      preflight: () => Promise.resolve(),
      accessGate: () => undefined,
    });
    expect(res.status).toBe('ok');
    expect(res.counts).toMatchObject({ rowsSeen: 10, rowsInserted: 1, rowsRejected: 1, rowsUnmatched: 1 });
    expect(res.cursor).toMatchObject({ done: true, watermark: '2024-05-01' });
    const up = rpcCalls.find((c) => c.fn === 'noesis_atlas_upsert_projects');
    expect((up?.args.p_rows as unknown[]).length).toBe(9);
    expect(JSON.stringify(rpcCalls)).not.toContain('Example Pvt Ltd Secret');
  });

  it('maps non-blocking errors to status error and unknown exceptions to internal_error', async () => {
    const a = fakeDb();
    const r1 = await runMaharera({
      db: a.db,
      source: SOURCE,
      trigger: 'cron',
      startCursor: initialCursor('2024-01-01'),
      fetchContext: ctx,
      budgetMs: 1000,
      preflight: () => Promise.resolve(),
      accessGate: () => undefined,
      fetchBatch: () => Promise.reject(new IngestError('request_timeout')),
    });
    expect(r1).toMatchObject({ status: 'error', errorCode: 'request_timeout' });
    const b = fakeDb();
    const r2 = await runMaharera({
      db: b.db,
      source: SOURCE,
      trigger: 'cron',
      startCursor: initialCursor('2024-01-01'),
      fetchContext: ctx,
      budgetMs: 1000,
      preflight: () => Promise.resolve(),
      accessGate: () => undefined,
      fetchBatch: () => Promise.reject(new Error('response body with secrets')),
    });
    expect(r2).toMatchObject({ status: 'error', errorCode: 'internal_error' });
    expect(JSON.stringify(b.rpcCalls)).not.toContain('secrets');
  });

  it('stops at the time budget as partial', async () => {
    const { db } = fakeDb();
    let t = 0;
    const res = await runMaharera({
      db,
      source: SOURCE,
      trigger: 'cron',
      startCursor: initialCursor('2024-01-01'),
      fetchContext: ctx,
      budgetMs: 100,
      now: () => (t += 60),
      preflight: () => Promise.resolve(),
      accessGate: () => undefined,
      fetchBatch: (c) => Promise.resolve({ rows: [row], nextCursor: { ...c, page: c.page + 1 }, done: false }),
    });
    expect(res.status).toBe('partial');
    expect(res.cursor.page).toBeGreaterThan(0);
  });
});

describe('decideStatus', () => {
  it('flags more than 20 percent rejected as partial', () => {
    expect(decideStatus({ ...emptyCounts(), rowsSeen: 10, rowsRejected: 2 }, true)).toBe('ok');
    expect(decideStatus({ ...emptyCounts(), rowsSeen: 10, rowsRejected: 3 }, true)).toBe('partial');
    expect(decideStatus(emptyCounts(), false)).toBe('partial');
  });
});
