/** Small LRU of live pools. Entries expire so DNS is re-resolved periodically. */
export interface Closable {
  close(): Promise<void>;
}

interface Entry<T extends Closable> {
  value: T;
  createdAt: number;
}

export class PoolCache<T extends Closable> {
  private readonly entries = new Map<string, Entry<T>>();

  constructor(
    private readonly maxEntries = 20,
    private readonly maxAgeMs = 5 * 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  get size(): number {
    return this.entries.size;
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

  delete(key: string): void {
    const e = this.entries.get(key);
    if (!e) return;
    this.entries.delete(key);
    void e.value.close().catch(() => undefined);
  }
}
