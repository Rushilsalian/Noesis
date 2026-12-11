/**
 * Layout cache. Layouts are stored in the browser's IndexedDB (database `noesis-lineage-layouts`),
 * keyed by the graph's sha-256 plus the cluster, so reopening the same file skips ELK and
 * ForceAtlas2. Nothing is sent anywhere. When IndexedDB is missing, blocked or fails, the cache
 * quietly becomes an in-memory map for the session.
 */
export interface LayoutCache {
  /** True while entries survive a page reload. */
  readonly persistent: boolean;
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
}

export const LAYOUT_DB_NAME = 'noesis-lineage-layouts';
const STORE = 'layouts';
const DB_VERSION = 1;
export const MAX_PERSISTED_ENTRIES = 600;
const OPEN_TIMEOUT_MS = 2000;
/** A cache read slower than this counts as a miss: recomputing is cheaper than waiting for a slow disk. */
export const READ_TIMEOUT_MS = 250;

export function layoutCacheKey(sha: string, scope: string, ...parts: string[]): string {
  return [sha, scope, ...parts].join('|');
}

export function createMemoryCache(max: number = 256): LayoutCache {
  const map = new Map<string, unknown>();
  return {
    persistent: false,
    get(key) {
      const value = map.get(key);
      if (value !== undefined) {
        // LRU: a hit moves the entry to the newest position.
        map.delete(key);
        map.set(key, value);
      }
      return Promise.resolve(value);
    },
    put(key, value) {
      map.delete(key);
      map.set(key, value);
      if (map.size > max) {
        const oldest = map.keys().next();
        if (!oldest.done) map.delete(oldest.value);
      }
      return Promise.resolve();
    },
  };
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('IndexedDB open timed out')), OPEN_TIMEOUT_MS);
    let opened: IDBOpenDBRequest;
    try {
      opened = factory.open(LAYOUT_DB_NAME, DB_VERSION);
    } catch (error) {
      clearTimeout(timer);
      reject(error instanceof Error ? error : new Error('IndexedDB unavailable'));
      return;
    }
    opened.onupgradeneeded = () => {
      const store = opened.result.createObjectStore(STORE, { keyPath: 'key' });
      store.createIndex('at', 'at');
    };
    opened.onsuccess = () => {
      clearTimeout(timer);
      resolve(opened.result);
    };
    opened.onerror = () => {
      clearTimeout(timer);
      reject(opened.error ?? new Error('IndexedDB open failed'));
    };
    opened.onblocked = () => {
      clearTimeout(timer);
      reject(new Error('IndexedDB open blocked'));
    };
  });
}

interface Row {
  key: string;
  at: number;
  value: unknown;
}

/**
 * Opens the persistent cache. Never rejects: any failure (no IndexedDB, private mode, quota,
 * a later read or write error) falls back to the memory cache.
 */
export async function openLayoutCache(
  factory: IDBFactory | undefined = typeof indexedDB === 'undefined' ? undefined : indexedDB,
  maxEntries: number = MAX_PERSISTED_ENTRIES,
): Promise<LayoutCache> {
  const memory = createMemoryCache();
  if (!factory) return memory;
  let db: IDBDatabase;
  try {
    db = await openDb(factory);
  } catch {
    return memory;
  }
  let broken = false;
  const fail = (): void => {
    broken = true;
    try {
      db.close();
    } catch {
      /* already closed */
    }
  };
  /** Refreshes a row's `at` so eviction is least-recently-used. Best effort: failures are ignored. */
  const touch = (key: string, value: unknown): void => {
    if (broken) return;
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.onerror = () => undefined;
      tx.onabort = () => undefined;
      tx.objectStore(STORE).put({ key, at: Date.now(), value } satisfies Row);
    } catch {
      /* not worth breaking the cache over */
    }
  };
  return {
    get persistent() {
      return !broken;
    },
    async get(key) {
      const fromMemory = await memory.get(key);
      if (fromMemory !== undefined) {
        touch(key, fromMemory);
        return fromMemory;
      }
      if (broken) return undefined;
      try {
        const read = request(db.transaction(STORE, 'readonly').objectStore(STORE).get(key)) as Promise<Row | undefined>;
        const row = await Promise.race([read, new Promise<undefined>((resolve) => setTimeout(resolve, READ_TIMEOUT_MS))]);
        if (row === undefined) return undefined;
        await memory.put(key, row.value);
        touch(key, row.value);
        return row.value;
      } catch {
        fail();
        return undefined;
      }
    },
    async put(key, value) {
      await memory.put(key, value);
      if (broken) return;
      try {
        const tx = db.transaction(STORE, 'readwrite');
        const done = new Promise<void>((resolve, reject) => {
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
          tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
        });
        done.catch(() => undefined);
        const store = tx.objectStore(STORE);
        store.put({ key, at: Date.now(), value } satisfies Row);
        const count = await request(store.count());
        if (count > maxEntries) {
          const excess = count - maxEntries;
          let removed = 0;
          await new Promise<void>((resolve, reject) => {
            const cursor = store.index('at').openCursor();
            cursor.onsuccess = () => {
              const c = cursor.result;
              if (!c || removed >= excess) {
                resolve();
                return;
              }
              c.delete();
              removed++;
              c.continue();
            };
            cursor.onerror = () => reject(cursor.error ?? new Error('IndexedDB cursor failed'));
          });
        }
        await done;
      } catch {
        fail();
      }
    },
  };
}

let shared: Promise<LayoutCache> | null = null;

/** One cache per page. */
export function getSharedLayoutCache(): Promise<LayoutCache> {
  shared ??= openLayoutCache();
  return shared;
}
