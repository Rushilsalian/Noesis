/**
 * Best-effort in-memory sliding window. On Vercel each warm instance has its own map, so this is
 * a speed bump, not a guarantee; device-code start also has a database-backed global cap.
 * Keys must already be hashed or opaque ids (never raw IPs).
 */
const hits = new Map<string, number[]>();
const MAX_KEYS = 10_000;

export function allow(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > MAX_KEYS) {
    for (const [k, v] of hits) {
      if (v.every((t) => now - t >= windowMs)) hits.delete(k);
    }
    if (hits.size > MAX_KEYS) hits.clear();
  }
  return true;
}

export function resetRateLimits(): void {
  hits.clear();
}
