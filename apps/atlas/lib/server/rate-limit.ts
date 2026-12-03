import { createHash } from 'node:crypto';

/** A fixed-window counter shared by every instance. Implementations throw on any failure. */
export interface LimitStore {
  hit(keys: string[], limits: number[], windowSeconds: number): Promise<{ allowed: boolean; retryAfterS: number }>;
}

export interface RateLimitRpc {
  rpc(
    fn: string,
    args: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { code?: string } | null }>;
}

/** Postgres store: the `noesis_rate_limit_hit` RPC (service role, server only). */
export function postgresStore(db: RateLimitRpc): LimitStore {
  return {
    async hit(keys, limits, windowSeconds) {
      const { data, error } = await db.rpc('noesis_rate_limit_hit', {
        p_keys: keys,
        p_limits: limits,
        p_window_seconds: windowSeconds,
      });
      if (error) throw new Error('rate_limit_rpc_failed');
      const row = Array.isArray(data) ? (data[0] as { allowed?: unknown; retry_after_s?: unknown } | undefined) : undefined;
      if (!row || typeof row.allowed !== 'boolean') throw new Error('rate_limit_bad_reply');
      return { allowed: row.allowed, retryAfterS: Math.max(1, Math.min(3600, Number(row.retry_after_s) || 1)) };
    },
  };
}

export type LimitVerdict =
  | { state: 'ok' }
  | { state: 'limited'; retryAfterS: number }
  /** The limiter could not be consulted. Callers MUST deny (fail closed). */
  | { state: 'unavailable'; retryAfterS: number };

export const UNAVAILABLE_RETRY_S = 5;
export const ATLAS_USER_LIMIT_PER_MIN = 120;

/** `sha256(bucket:id)` as hex: the only form that is ever stored or sent to the database. */
export function bucketKey(bucket: string, id: string): string {
  return createHash('sha256').update(`${bucket}:${id}`).digest('hex');
}

/** Counts one hit against the per-user Atlas limit. Any failure is `unavailable`, never allowed. */
export async function atlasRateLimit(store: LimitStore, userId: string): Promise<LimitVerdict> {
  try {
    const r = await store.hit([bucketKey('atlas.user', userId)], [ATLAS_USER_LIMIT_PER_MIN], 60);
    if (typeof r?.allowed !== 'boolean') throw new Error('bad_reply');
    return r.allowed ? { state: 'ok' } : { state: 'limited', retryAfterS: Math.max(1, r.retryAfterS) };
  } catch {
    return { state: 'unavailable', retryAfterS: UNAVAILABLE_RETRY_S };
  }
}
