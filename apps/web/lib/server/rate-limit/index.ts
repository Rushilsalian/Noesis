import { createHash, createHmac } from 'node:crypto';
import { getDb } from '../db';
import { allow } from '../lineage/rate-limit';

/** A fixed-window counter shared by every instance. Implementations throw on any failure. */
export interface LimitStore {
  hit(keys: string[], limits: number[], windowSeconds: number): Promise<{ allowed: boolean; retryAfterS: number }>;
}

/** Postgres store: the `noesis_rate_limit_hit` RPC (service role, server only). */
export const postgresStore: LimitStore = {
  async hit(keys, limits, windowSeconds) {
    const { data, error } = await getDb().rpc('noesis_rate_limit_hit', {
      p_keys: keys,
      p_limits: limits,
      p_window_seconds: windowSeconds,
    });
    if (error) throw new Error('rate_limit_rpc_failed');
    const row = Array.isArray(data) ? data[0] : null;
    if (!row || typeof row.allowed !== 'boolean') throw new Error('rate_limit_bad_reply');
    return { allowed: row.allowed, retryAfterS: Math.max(1, Math.min(3600, Number(row.retry_after_s) || 1)) };
  },
};

let store: LimitStore = postgresStore;

/** Test hook: swap the store. Pass null to restore the Postgres store. */
export function setLimitStore(next: LimitStore | null): void {
  store = next ?? postgresStore;
}

export interface Limit {
  /** Namespace, e.g. 'embed.jti'. */
  bucket: string;
  /** Opaque id (uuid, jti, hmac). Never a raw IP or tenant value. */
  id: string;
  limit: number;
}

export type LimitVerdict =
  | { state: 'ok' }
  | { state: 'limited'; retryAfterS: number }
  /** The limiter could not be consulted. Callers MUST deny (fail closed). */
  | { state: 'unavailable'; retryAfterS: number };

export const UNAVAILABLE_RETRY_S = 5;

/** `sha256(bucket:id)` as hex: the only form that is ever stored or sent to the database. */
export function bucketKey(bucket: string, id: string): string {
  return createHash('sha256').update(`${bucket}:${id}`).digest('hex');
}

/**
 * Counts one hit against every limit (1-4) in a single round trip. ANY failure, malformed
 * input or error from the store is reported as `unavailable`; it is never treated as allowed.
 */
export async function rateLimitHit(limits: Limit[], windowSeconds = 60): Promise<LimitVerdict> {
  try {
    if (limits.length < 1 || limits.length > 4) throw new Error('bad_limit_count');
    const keys = limits.map((l) => bucketKey(l.bucket, l.id));
    if (new Set(keys).size !== keys.length) throw new Error('duplicate_key');
    const r = await store.hit(
      keys,
      limits.map((l) => l.limit),
      windowSeconds,
    );
    if (typeof r?.allowed !== 'boolean') throw new Error('bad_reply');
    return r.allowed ? { state: 'ok' } : { state: 'limited', retryAfterS: Math.max(1, r.retryAfterS) };
  } catch {
    return { state: 'unavailable', retryAfterS: UNAVAILABLE_RETRY_S };
  }
}

export const IP_SECRET_MIN_LENGTH = 32;

/** True when the IP secret is usable. Production without it must fail closed. */
export function ipSecretConfigured(secret = process.env.NOESIS_RATE_LIMIT_IP_SECRET): boolean {
  return typeof secret === 'string' && secret.length >= IP_SECRET_MIN_LENGTH;
}

/** Keyed hash of a client IP (NOESIS_RATE_LIMIT_IP_SECRET, >= 32 chars). Raw IPs are never stored or logged. */
export function ipBucketId(request: Request, secret = process.env.NOESIS_RATE_LIMIT_IP_SECRET): string {
  const fwd = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0] ?? '';
  const ip = fwd.trim().slice(0, 64) || 'unknown';
  // Outside production a missing secret collapses every client into one (stricter) bucket
  // instead of hashing unkeyed. Production never gets here: see allowUnauthenticatedFailure.
  if (!ipSecretConfigured(secret)) return 'unkeyed';
  return createHmac('sha256', secret as string).update(ip).digest('hex');
}

/**
 * Best-effort, per-instance flood guard for UNAUTHENTICATED failures only (bad token / bad key).
 * Durable limits apply once a request is authenticated. Returns false when the IP is over budget,
 * and ALWAYS false in production when the IP secret is missing or short (fail closed).
 */
export function allowUnauthenticatedFailure(request: Request, now = Date.now()): boolean {
  if (process.env.VERCEL_ENV === 'production' && !ipSecretConfigured()) return false;
  return allow(`unauth:${ipBucketId(request)}`, 60, 60_000, now);
}
