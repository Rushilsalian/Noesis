import { describe, expect, it } from 'vitest';
import { LAYOUT_DB_NAME, READ_TIMEOUT_MS, createMemoryCache, layoutCacheKey, openLayoutCache } from './layout-cache';

describe('memory cache', () => {
  it('stores values and evicts the oldest past its limit', async () => {
    const cache = createMemoryCache(2);
    await cache.put('a', 1);
    await cache.put('b', 2);
    await cache.put('c', 3);
    expect(await cache.get('a')).toBeUndefined();
    expect(await cache.get('b')).toBe(2);
    expect(await cache.get('c')).toBe(3);
    expect(cache.persistent).toBe(false);
  });

  it('builds keys from the graph sha, a scope and the cluster', () => {
    expect(layoutCacheKey('abc', 'ov-force', 'sales', '500')).toBe('abc|ov-force|sales|500');
  });
});

/** Minimal in-memory IndexedDB: just what layout-cache.ts uses. */
function fakeIndexedDb(options: { failOpen?: boolean; failWrites?: boolean; hangReads?: boolean } = {}): { factory: IDBFactory; rows: Map<string, { key: string; at: number; value: unknown }>; opened: string[] } {
  const rows = new Map<string, { key: string; at: number; value: unknown }>();
  const opened: string[] = [];
  const done = <T>(fn: () => T): IDBRequest<T> => {
    const req = {} as IDBRequest<T>;
    queueMicrotask(() => {
      try {
        (req as { result: T }).result = fn();
        req.onsuccess?.({} as Event);
      } catch (error) {
        (req as { error: unknown }).error = error;
        req.onerror?.({} as Event);
      }
    });
    return req;
  };
  const store = {
    get: (key: string) => (options.hangReads ? ({} as IDBRequest<unknown>) : done(() => rows.get(key))),
    put: (row: { key: string; at: number; value: unknown }) => {
      if (options.failWrites) throw new Error('quota');
      rows.set(row.key, row);
      return done(() => row.key);
    },
    count: () => done(() => rows.size),
    index: () => ({
      openCursor: () => {
        const sorted = [...rows.values()].sort((a, b) => a.at - b.at);
        let i = 0;
        const req = {} as IDBRequest<IDBCursorWithValue | null>;
        const step = (): void => {
          const row = sorted[i];
          (req as { result: unknown }).result = row
            ? { delete: () => rows.delete(row.key), continue: () => { i++; queueMicrotask(step); } }
            : null;
          req.onsuccess?.({} as Event);
        };
        queueMicrotask(step);
        return req;
      },
    }),
    createIndex: () => undefined,
  };
  const factory = {
    open: (name: string) => {
      opened.push(name);
      const req = {} as IDBOpenDBRequest;
      queueMicrotask(() => {
        if (options.failOpen) {
          (req as { error: unknown }).error = new Error('denied');
          req.onerror?.({} as Event);
          return;
        }
        const db = {
          createObjectStore: () => store,
          transaction: () => {
            const tx = { objectStore: () => store } as unknown as IDBTransaction;
            setTimeout(() => tx.oncomplete?.({} as Event), 5);
            return tx;
          },
          close: () => undefined,
        };
        (req as { result: unknown }).result = db;
        req.onupgradeneeded?.({} as IDBVersionChangeEvent);
        req.onsuccess?.({} as Event);
      });
      return req;
    },
  } as unknown as IDBFactory;
  return { factory, rows, opened };
}

describe('openLayoutCache', () => {
  it('falls back to memory when IndexedDB does not exist', async () => {
    const cache = await openLayoutCache(undefined);
    expect(cache.persistent).toBe(false);
    await cache.put('k', { a: 1 });
    expect(await cache.get('k')).toEqual({ a: 1 });
  });

  it('falls back to memory when opening throws or fails', async () => {
    const throwing = { open: () => { throw new Error('SecurityError'); } } as unknown as IDBFactory;
    const a = await openLayoutCache(throwing);
    await a.put('k', 1);
    expect(a.persistent).toBe(false);
    expect(await a.get('k')).toBe(1);
    const b = await openLayoutCache(fakeIndexedDb({ failOpen: true }).factory);
    expect(b.persistent).toBe(false);
    await b.put('k', 2);
    expect(await b.get('k')).toBe(2);
  });

  it('persists entries in the layout database and reads them back after a reopen', async () => {
    const db = fakeIndexedDb();
    const first = await openLayoutCache(db.factory);
    expect(first.persistent).toBe(true);
    expect(db.opened).toEqual([LAYOUT_DB_NAME]);
    await first.put('graph|detail|sales', { width: 1 });
    expect(db.rows.get('graph|detail|sales')?.value).toEqual({ width: 1 });
    const second = await openLayoutCache(db.factory);
    expect(await second.get('graph|detail|sales')).toEqual({ width: 1 });
    expect(await second.get('missing')).toBeUndefined();
  });

  it('evicts the oldest rows beyond its limit', async () => {
    const db = fakeIndexedDb();
    const cache = await openLayoutCache(db.factory, 3);
    for (let i = 0; i < 5; i++) {
      await cache.put(`k${i}`, i);
      await new Promise((r) => setTimeout(r, 2));
    }
    expect(db.rows.size).toBe(3);
    expect([...db.rows.keys()].sort()).toEqual(['k2', 'k3', 'k4']);
  });

  it('evicts least recently used: a hit refreshes the row and copies it into memory', async () => {
    const db = fakeIndexedDb();
    const writer = await openLayoutCache(db.factory, 3);
    for (let i = 0; i < 3; i++) {
      await writer.put(`k${i}`, i);
      await new Promise((r) => setTimeout(r, 2));
    }
    const cache = await openLayoutCache(db.factory, 3);
    const before = db.rows.get('k0')?.at ?? 0;
    expect(await cache.get('k0')).toBe(0); // IDB hit
    expect(db.rows.get('k0')?.at).toBeGreaterThan(before);
    db.rows.delete('k0');
    expect(await cache.get('k0')).toBe(0); // now served from memory
    await new Promise((r) => setTimeout(r, 2));
    await cache.put('k3', 3);
    expect([...db.rows.keys()].sort()).toEqual(['k0', 'k2', 'k3']);
  });

  it('memory cache evicts least recently used', async () => {
    const cache = createMemoryCache(2);
    await cache.put('a', 1);
    await cache.put('b', 2);
    await cache.get('a');
    await cache.put('c', 3);
    expect(await cache.get('b')).toBeUndefined();
    expect(await cache.get('a')).toBe(1);
  });

  it('treats a read that never answers as a miss instead of hanging', async () => {
    const db = fakeIndexedDb({ hangReads: true });
    const cache = await openLayoutCache(db.factory);
    const started = Date.now();
    expect(await cache.get('never-written')).toBeUndefined();
    expect(Date.now() - started).toBeLessThan(READ_TIMEOUT_MS + 500);
  });

  it('keeps working in memory after a write fails', async () => {
    const db = fakeIndexedDb({ failWrites: true });
    const cache = await openLayoutCache(db.factory);
    await cache.put('k', 'v');
    expect(cache.persistent).toBe(false);
    expect(await cache.get('k')).toBe('v');
    await cache.put('k2', 'v2');
    expect(await cache.get('k2')).toBe('v2');
  });
});
