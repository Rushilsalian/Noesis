import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFakeService, type Call, type Reply } from './test-fakes';

const h = vi.hoisted(() => ({ service: null as unknown }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.service }));

import { sweepAllOrphans, sweepOwnerFolder, type SweepBudget } from './orphans';

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
const OLD = new Date(Date.now() - 4 * 3600_000).toISOString();
const YOUNG = new Date(Date.now() - 3600_000).toISOString();
const budget = (remaining = 5000, ms = 60_000): SweepBudget => ({
  remaining,
  deadline: Date.now() + ms,
});

type Entry = { name: string; created_at?: string | null; id?: string | null };

let replies: (c: Call) => Reply;
let fake: ReturnType<typeof makeFakeService>;
let tree: Record<string, Entry[]>;

/** Serves Storage listings from `tree`, honouring offset and limit. */
function mockList() {
  fake.storage.list.mockImplementation(
    async (prefix: string, opts: { limit: number; offset: number }) => ({
      data: (tree[prefix] ?? []).slice(opts.offset, opts.offset + opts.limit),
      error: null,
    }),
  );
}
const fileEntries = (start: number, n: number, created = OLD): Entry[] =>
  Array.from({ length: n }, (_, i) => ({ name: `${uuid(start + i)}.json`, id: 'x', created_at: created }));

/** No report rows exist unless a test says otherwise. */
const noRows = (c: Call): Reply => (c.table === 'noesis_lineage_reports' ? { data: [] } : {});

beforeEach(() => {
  tree = {};
  replies = noRows;
  fake = makeFakeService((c) => replies(c));
  h.service = fake.client;
  fake.storage.remove.mockResolvedValue({ data: [], error: null });
  mockList();
});

const removedPaths = () => fake.storage.remove.mock.calls.flatMap((c) => c[0] as string[]);
const OWNER = uuid(900_001);

describe('sweepOwnerFolder', () => {
  it('pages the file listing past 1000 entries and removes every orphan', async () => {
    tree[`reports/${OWNER}`] = fileEntries(1, 2500);
    const b = budget();
    const removed = await sweepOwnerFolder(fake.client as never, OWNER, b);
    expect(removed).toBe(2500);
    expect(b.remaining).toBe(2500);
    const offsets = fake.storage.list.mock.calls.map((c) => (c[1] as { offset: number }).offset);
    expect(offsets).toEqual([0, 1000, 2000]);
    expect(new Set(removedPaths()).size).toBe(2500);
    expect(removedPaths().every((p) => p.startsWith(`reports/${OWNER}/`))).toBe(true);
  });

  it('applies the safety rules: age, name shape, created_at, existing row', async () => {
    tree[`reports/${OWNER}`] = [
      { name: `${uuid(1)}.json`, created_at: OLD }, // orphan
      { name: `${uuid(2)}.json`, created_at: OLD }, // has a row
      { name: `${uuid(3)}.json`, created_at: YOUNG }, // may still be uploading
      { name: `${uuid(4)}.json`, created_at: null }, // unknown age
      { name: `${uuid(5)}.json.bak`, created_at: OLD }, // wrong shape
      { name: 'notes.txt', created_at: OLD },
      { name: `${uuid(0xabc).toUpperCase()}.json`, created_at: OLD }, // not canonical
    ];
    replies = (c) => (c.table === 'noesis_lineage_reports' ? { data: [{ id: uuid(2) }] } : {});
    const removed = await sweepOwnerFolder(fake.client as never, OWNER, budget());
    expect(removed).toBe(1);
    expect(removedPaths()).toEqual([`reports/${OWNER}/${uuid(1)}.json`]);
  });

  it('never deletes when the row lookup fails', async () => {
    tree[`reports/${OWNER}`] = fileEntries(1, 3);
    replies = (c) => (c.table === 'noesis_lineage_reports' ? { error: { code: 'XX000' } } : {});
    expect(await sweepOwnerFolder(fake.client as never, OWNER, budget())).toBe(0);
    expect(fake.storage.remove).not.toHaveBeenCalled();
  });

  it('refuses a non-uuid owner folder without listing', async () => {
    expect(await sweepOwnerFolder(fake.client as never, '../other', budget())).toBe(0);
    expect(fake.storage.list).not.toHaveBeenCalled();
  });

  it('stops at the removal budget', async () => {
    tree[`reports/${OWNER}`] = fileEntries(1, 20);
    const b = budget(5);
    expect(await sweepOwnerFolder(fake.client as never, OWNER, b)).toBe(5);
    expect(b.remaining).toBe(0);
    expect(removedPaths()).toHaveLength(5);
  });

  it('does nothing once the wall-clock deadline has passed', async () => {
    tree[`reports/${OWNER}`] = fileEntries(1, 20);
    expect(await sweepOwnerFolder(fake.client as never, OWNER, budget(100, -1))).toBe(0);
    expect(fake.storage.remove).not.toHaveBeenCalled();
  });
});

describe('sweepAllOrphans', () => {
  it('pages more than 500 owner folders and sweeps all of them', async () => {
    const owners = Array.from({ length: 650 }, (_, i) => uuid(10_000 + i));
    tree.reports = owners.map((name) => ({ name, id: null }));
    owners.forEach((o, i) => {
      tree[`reports/${o}`] = fileEntries(100_000 + i, 1);
    });
    const removed = await sweepAllOrphans(fake.client as never, budget());
    expect(removed).toBe(650);
    const folderOffsets = fake.storage.list.mock.calls
      .filter((c) => c[0] === 'reports')
      .map((c) => (c[1] as { offset: number }).offset);
    expect(folderOffsets).toEqual([0, 100, 200, 300, 400, 500, 600]);
    expect(new Set(removedPaths()).size).toBe(650);
  });

  it('skips non-uuid folder names', async () => {
    tree.reports = [{ name: '..', id: null }, { name: 'stray', id: null }];
    expect(await sweepAllOrphans(fake.client as never, budget())).toBe(0);
    expect(fake.storage.list).toHaveBeenCalledTimes(1);
  });

  it('stops at the budget across owners and spends it on recently active owners first', async () => {
    const quiet = uuid(20_001);
    const busy = uuid(20_002);
    tree.reports = [
      { name: quiet, id: null },
      { name: busy, id: null },
    ];
    tree[`reports/${quiet}`] = fileEntries(1, 10);
    tree[`reports/${busy}`] = fileEntries(100, 10);
    replies = (c) => {
      if (c.table === 'noesis_lineage_report_events') return { data: [{ owner_id: busy }] };
      return noRows(c);
    };
    const removed = await sweepAllOrphans(fake.client as never, budget(10));
    expect(removed).toBe(10);
    expect(removedPaths().every((p) => p.startsWith(`reports/${busy}/`))).toBe(true);
    const ev = fake.calls.find((c) => c.table === 'noesis_lineage_report_events');
    const since = ev?.filters.find(([k]) => k === 'gte:created_at')?.[1] as string;
    const hours = (Date.now() - new Date(since).getTime()) / 3600_000;
    expect(hours).toBeGreaterThan(47.9);
    expect(hours).toBeLessThan(48.1);
  });
});
