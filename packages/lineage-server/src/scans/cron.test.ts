import { describe, expect, it, vi } from 'vitest';

vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => ({}) }));
vi.mock('@noesis/db/rls', () => ({ withUserRls: async () => undefined }));

import { createScansCronHandlers, runScansCron, type CronDb, type CronQuery } from './cron';
import type { ScanStorage } from './ports';

const NOW = Date.parse('2026-12-11T03:15:00Z');

function fakeDb(tables: Record<string, unknown[]>) {
  const log: { table: string; op: string; filters: [string, unknown][]; values?: unknown }[] = [];
  const db: CronDb = {
    rpc: async (fn) => {
      log.push({ table: fn, op: 'rpc', filters: [] });
      return {
        data: [
          { catalog_path: 'catalogs/w/s1.json' },
          { catalog_path: null },
          { catalog_path: 'catalogs/w/s2.json' },
        ],
        error: null,
      };
    },
    from(table: string): CronQuery {
      const call = {
        table,
        op: 'select',
        filters: [] as [string, unknown][],
        values: undefined as unknown,
      };
      const q: CronQuery = {
        select: () => q,
        update: (v) => {
          call.op = 'update';
          call.values = v;
          return q;
        },
        delete: () => {
          call.op = 'delete';
          return q;
        },
        eq: (c, v) => (call.filters.push([`eq:${c}`, v]), q),
        lt: (c, v) => (call.filters.push([`lt:${c}`, v]), q),
        gt: (c, v) => (call.filters.push([`gt:${c}`, v]), q),
        order: () => q,
        not: (c) => (call.filters.push([`not:${c}`, null]), q),
        in: (c, v) => (call.filters.push([`in:${c}`, v]), q),
        limit: () => q,
        then: (ok, bad) => {
          log.push(call);
          const isUpload = call.filters.some(([k]) => k === 'eq:origin');
          const isExpired = call.filters.some(([k]) => k === 'lt:expires_at');
          const isFailed = call.filters.some(([k]) => k === 'lt:finished_at');
          const isLookup = call.filters.some(([k]) => k === 'in:id') && call.op === 'select';
          const data =
            call.op !== 'select'
              ? null
              : isLookup
                ? (tables.existing ?? [])
                : isFailed
                  ? (tables.failed ?? [])
                  : isUpload
                    ? tables.pending
                    : isExpired
                      ? tables.expired
                      : [];
          return Promise.resolve({ data, error: null }).then(ok, bad);
        },
      };
      return q;
    },
  };
  return { db, log };
}

function fakeStorage(listing: Record<string, { name: string; createdAt: string | null }[]>) {
  const removed: string[][] = [];
  const storage: ScanStorage = {
    upload: async () => true,
    signedDownloadUrl: async () => null,
    signedUploadUrl: async () => null,
    download: async () => null,
    remove: async (p) => (removed.push(p), true),
    list: async (prefix, limit, offset) => (listing[prefix] ?? []).slice(offset, offset + limit),
  };
  return { storage, removed };
}

describe('lineage scans cron', () => {
  it('fails stale scans, removes catalogs older than an hour, deletes expired scans and pending uploads', async () => {
    const { db, log } = fakeDb({
      expired: [{ id: 'e1', storage_path: 'scans/w/e1.json', catalog_path: null }],
      pending: [{ id: 'p1', storage_path: 'scans/w/p1.json', catalog_path: null }],
    });
    const { storage, removed } = fakeStorage({
      catalogs: [{ name: 'w', createdAt: null }],
      'catalogs/w': [
        { name: 'old.json', createdAt: '2026-12-11T01:00:00Z' },
        { name: 'fresh.json', createdAt: '2026-12-11T03:00:00Z' },
      ],
    });
    const counts = await runScansCron({ db, storage, now: () => NOW });
    expect(counts).toEqual({
      failedStale: 3,
      catalogsRemoved: 1,
      expiredScans: 1,
      pendingUploads: 1,
      failedResults: 0,
      orphanResults: 0,
    });
    expect(removed).toContainEqual(['catalogs/w/s1.json', 'catalogs/w/s2.json']);
    expect(removed).toContainEqual(['catalogs/w/old.json']);
    expect(removed.flat()).not.toContain('catalogs/w/fresh.json');
    expect(removed).toContainEqual(['scans/w/e1.json']);
    expect(log[0]).toMatchObject({ table: 'noesis_lineage_fail_stale_scans' });
    // rows are deleted only after their objects
    expect(log.some((c) => c.op === 'delete' && JSON.stringify(c.filters).includes('e1'))).toBe(
      true,
    );
  });

  it('pages through every catalog folder and file, not just the first page', async () => {
    const { db } = fakeDb({ expired: [], pending: [] });
    const folders = Array.from({ length: 250 }, (_, i) => ({ name: `w${i}`, createdAt: null }));
    const lastFiles = Array.from({ length: 700 }, (_, i) => ({
      name: `f${i}.json`,
      createdAt: '2026-12-11T01:00:00Z',
    }));
    const { storage, removed } = fakeStorage({ catalogs: folders, 'catalogs/w249': lastFiles });
    const counts = await runScansCron({ db, storage, now: () => NOW });
    expect(counts.catalogsRemoved).toBe(700);
    expect(removed.flat()).toContain('catalogs/w249/f699.json');
  });

  it('removes result objects of old failed scans but keeps the rows', async () => {
    const { db, log } = fakeDb({
      expired: [],
      pending: [],
      failed: [{ id: 'f1', storage_path: 'scans/w/f1.json', catalog_path: null }],
    });
    const { storage, removed } = fakeStorage({});
    const counts = await runScansCron({ db, storage, now: () => NOW });
    expect(counts.failedResults).toBe(1);
    expect(removed).toContainEqual(['scans/w/f1.json']);
    const q = log.find((c) => c.filters.some(([k]) => k === 'lt:finished_at'));
    expect(q?.filters).toContainEqual(['eq:status', 'failed']);
    expect(q?.filters).toContainEqual([
      'lt:finished_at',
      new Date(NOW - 10 * 60_000).toISOString(),
    ]);
    expect(q?.filters).toContainEqual([
      'gt:finished_at',
      new Date(NOW - 72 * 60 * 60_000).toISOString(),
    ]);
    expect(log.some((c) => c.op === 'delete')).toBe(false);
  });

  it('sweeps result objects with no row, older than 3 h, and keeps ones with a row, newer or misnamed', async () => {
    const ORPHAN = '11111111-1111-4111-8111-111111111111';
    const HAS_ROW = '22222222-2222-4222-8222-222222222222';
    const NEW = '33333333-3333-4333-8333-333333333333';
    const { db, log } = fakeDb({ expired: [], pending: [], existing: [{ id: HAS_ROW }] });
    const { storage, removed } = fakeStorage({
      scans: [{ name: 'w', createdAt: null }],
      'scans/w': [
        { name: `${ORPHAN}.json`, createdAt: '2026-12-11T00:00:00Z' },
        { name: `${HAS_ROW}.json`, createdAt: '2026-12-11T00:00:00Z' },
        { name: `${NEW}.json`, createdAt: '2026-12-11T03:00:00Z' },
        // Not a scan id: never looked up (it would fail the uuid cast for the whole batch) and never removed.
        { name: 'not-a-scan.json', createdAt: '2026-12-11T00:00:00Z' },
      ],
    });
    const counts = await runScansCron({ db, storage, now: () => NOW });
    expect(counts.orphanResults).toBe(1);
    expect(removed.flat()).toContain(`scans/w/${ORPHAN}.json`);
    expect(removed.flat()).not.toContain(`scans/w/${HAS_ROW}.json`);
    expect(removed.flat()).not.toContain(`scans/w/${NEW}.json`);
    expect(removed.flat()).not.toContain('scans/w/not-a-scan.json');
    const lookups = log.filter((c) => c.op === 'select' && c.filters.some(([k]) => k === 'in:id'));
    expect(
      lookups.flatMap((c) =>
        c.filters.filter(([k]) => k === 'in:id').flatMap(([, v]) => v as string[]),
      ),
    ).not.toContain('not-a-scan');
  });

  it('does not delete rows when storage removal fails', async () => {
    const { db, log } = fakeDb({
      expired: [{ id: 'e1', storage_path: 'scans/w/e1.json', catalog_path: null }],
      pending: [],
    });
    const { storage } = fakeStorage({});
    storage.remove = async () => false;
    const counts = await runScansCron({ db, storage, now: () => NOW });
    expect(counts.expiredScans).toBe(0);
    expect(log.some((c) => c.op === 'delete')).toBe(false);
  });

  it('requires CRON_SECRET', async () => {
    vi.stubEnv('CRON_SECRET', 'cron-secret');
    const { db } = fakeDb({ expired: [], pending: [] });
    const { storage } = fakeStorage({});
    const handler = createScansCronHandlers({ db, storage, now: () => NOW });
    const url = 'https://lineage.example.com/api/cron/lineage-scans';
    expect((await handler.GET(new Request(url))).status).toBe(401);
    expect(
      (await handler.GET(new Request(url, { headers: { authorization: 'Bearer wrong' } }))).status,
    ).toBe(401);
    const ok = await handler.GET(
      new Request(url, { headers: { authorization: 'Bearer cron-secret' } }),
    );
    expect(ok.status).toBe(200);
    vi.stubEnv('CRON_SECRET', '');
    expect(
      (await handler.GET(new Request(url, { headers: { authorization: 'Bearer ' } }))).status,
    ).toBe(401);
    vi.unstubAllEnvs();
  });
});
