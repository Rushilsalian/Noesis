import { allow } from '../lineage/rate-limit';
import { failResult, type Result } from '../lineage/result';

/**
 * Reusable per-user + per-workspace rate limit for routes that open connections to customer
 * databases or run expensive work (connection test, schema browser, tenant picker, preview).
 *
 * KNOWN LIMITATION (v1): in-memory sliding window, per warm Vercel instance. It is a speed
 * bump against hammering, not a global guarantee; a database-backed counter is the follow-up.
 */
export interface RateLimitSpec {
  /** Stable bucket name, e.g. 'datasource.test'. */
  bucket: string;
  perUser: number;
  perWorkspace: number;
  windowMs: number;
}

export const DATASOURCE_TEST_LIMIT: RateLimitSpec = {
  bucket: 'datasource.test',
  perUser: 10,
  perWorkspace: 30,
  windowMs: 60_000,
};
export const DATASOURCE_SCHEMA_LIMIT: RateLimitSpec = {
  bucket: 'datasource.schema',
  perUser: 30,
  perWorkspace: 90,
  windowMs: 60_000,
};

/** Returns a 429 result when either limit is exceeded, otherwise null. Keys are opaque ids only. */
export function enforceRateLimit(
  spec: RateLimitSpec,
  userId: string,
  workspaceId: string,
  now: number = Date.now(),
): Result<never> | null {
  const userOk = allow(`${spec.bucket}:u:${userId}`, spec.perUser, spec.windowMs, now);
  const wsOk = allow(`${spec.bucket}:w:${workspaceId}`, spec.perWorkspace, spec.windowMs, now);
  return userOk && wsOk ? null : failResult(429, 'rate_limited', 'Too many requests. Try again shortly.');
}
