/**
 * Small LRU of live pools. Entries expire so DNS is re-resolved periodically.
 *
 * Eviction (LRU, expiry, replacement, `delete`) never closes a pool that is in use: work runs
 * through `run(value, fn)`, which counts in-flight calls. An evicted value is retired and closed
 * when its last in-flight call settles (immediately when idle).
 */
export interface Closable {
  close(): Promise<void>;
}

interface Entry<T extends Closable> {
  value: T;
  createdAt: number;
}

interface Usage {
  inflight: number;
  retired: boolean;
}

export class PoolCache<T extends Closable> {
  private readonly entries = new Map<string, Entry<T>>();
  private readonly usage = new Map<T, Usage>();

  constructor(
    private readonly maxEntries = 20,
    private readonly maxAgeMs = 5 * 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  get size(): number {
    return this.entries.size;
  }

  keys(): string[] {
    return [...this.entries.keys()];
  }

  get(key: string): T | undefined {
    const e = this.entries.get(key);
    if (!e) return undefined;
    if (this.now() - e.createdAt > this.maxAgeMs) {
      this.delete(key);
      return undefined;
    }
    // refresh recency
    this.entries.delete(key);
    this.entries.set(key, e);
    return e.value;
  }

  set(key: string, value: T): void {
    this.delete(key);
    this.entries.set(key, { value, createdAt: this.now() });
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.delete(oldest);
    }
  }

  /** Removes the entry. The value is closed now if idle, otherwise after its last in-flight call. */
  delete(key: string): void {
    const e = this.entries.get(key);
    if (!e) return;
    this.entries.delete(key);
    const u = this.usage.get(e.value);
    if (u && u.inflight > 0) {
      u.retired = true;
      return;
    }
    this.usage.delete(e.value);
    void e.value.close().catch(() => undefined);
  }

  /** Runs `fn` while holding a lease on `value`, so eviction cannot close it underneath. */
  async run<R>(value: T, fn: () => Promise<R>): Promise<R> {
    let u = this.usage.get(value);
    if (!u) {
      u = { inflight: 0, retired: false };
      this.usage.set(value, u);
    }
    u.inflight += 1;
    try {
      return await fn();
    } finally {
      u.inflight -= 1;
      if (u.inflight === 0 && u.retired) {
        this.usage.delete(value);
        void value.close().catch(() => undefined);
      }
    }
  }
}
