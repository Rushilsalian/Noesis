import { rateLimitHit } from '../rate-limit';
import { rateLimited, type EResult } from '../embed/result';

import { DATASOURCE_SCHEMA_LIMIT, DATASOURCE_TEST_LIMIT, type RateLimitSpec } from '@noesis/query-engine/datasources';

export { DATASOURCE_SCHEMA_LIMIT, DATASOURCE_TEST_LIMIT };
export type { RateLimitSpec };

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
