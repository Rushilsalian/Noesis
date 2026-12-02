import type { LimitStore } from './index';

/** Fixed-window in-memory store for unit tests only. Never used by route code. */
export function createMemoryStore(now: () => number = Date.now): LimitStore & { calls: number } {
  const counts = new Map<string, number>();
  const store = {
    calls: 0,
    async hit(keys: string[], limits: number[], windowSeconds: number) {
      store.calls += 1;
      const windowMs = windowSeconds * 1000;
      const start = Math.floor(now() / windowMs) * windowMs;
      let allowed = true;
      keys.forEach((k, i) => {
        const id = `${k}:${start}`;
        const n = (counts.get(id) ?? 0) + 1;
        counts.set(id, n);
        if (n > (limits[i] ?? 0)) allowed = false;
      });
      return { allowed, retryAfterS: Math.max(1, Math.ceil((start + windowMs - now()) / 1000)) };
    },
  };
  return store;
}
