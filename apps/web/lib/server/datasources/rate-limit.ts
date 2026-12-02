import { allow } from '../lineage/rate-limit';
import { fail, type EResult } from '../embed/result';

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

/** Console preview queries: interactive, one per edit. */
export const QUERY_PREVIEW_LIMIT: RateLimitSpec = {
  bucket: 'query.preview',
  perUser: 120,
  perWorkspace: 400,
  windowMs: 60_000,
};
/** Saved-chart runs: a 24-chart dashboard refresh is 24 calls, so this is deliberately generous. */
export const QUERY_CHART_LIMIT: RateLimitSpec = {
  bucket: 'query.chart',
  perUser: 600,
  perWorkspace: 1800,
  windowMs: 60_000,
};
export const DATASET_TENANTS_LIMIT: RateLimitSpec = {
  bucket: 'dataset.tenants',
  perUser: 60,
  perWorkspace: 240,
  windowMs: 60_000,
};

/** Returns a 429 result when either limit is exceeded, otherwise null. Keys are opaque ids only. */
export function enforceRateLimit(
  spec: RateLimitSpec,
  userId: string,
  workspaceId: string,
  now: number = Date.now(),
): EResult<never> | null {
  const userOk = allow(`${spec.bucket}:u:${userId}`, spec.perUser, spec.windowMs, now);
  const wsOk = allow(`${spec.bucket}:w:${workspaceId}`, spec.perWorkspace, spec.windowMs, now);
  return userOk && wsOk ? null : fail('rate_limited');
}
