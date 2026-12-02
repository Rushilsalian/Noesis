import { rateLimitHit } from '../rate-limit';
import { rateLimited, type EResult } from '../embed/result';

/**
 * Reusable per-user + per-workspace rate limit for routes that open connections to customer
 * databases or run expensive work (connection test, schema browser, tenant picker, preview).
 *
 * Durable fixed-window counters in Postgres (`noesis_rate_limit_hit`), shared by every instance.
 * If the limiter cannot be consulted the request is denied (fail closed), never allowed.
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

/**
 * Returns a 429 result when either limit is exceeded or the limiter is unavailable, otherwise
 * null. Keys are opaque ids only (hashed before they reach the database).
 */
export async function enforceRateLimit(
  spec: RateLimitSpec,
  userId: string,
  workspaceId: string,
): Promise<EResult<never> | null> {
  const verdict = await rateLimitHit(
    [
      { bucket: `${spec.bucket}:u`, id: userId, limit: spec.perUser },
      { bucket: `${spec.bucket}:w`, id: workspaceId, limit: spec.perWorkspace },
    ],
    Math.max(1, Math.round(spec.windowMs / 1000)),
  );
  return verdict.state === 'ok' ? null : rateLimited(verdict.retryAfterS);
}
