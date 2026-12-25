/**
 * Per-user + per-workspace limit spec for routes that open connections to customer databases. The counters
 * themselves live in the host app (durable fixed windows in Postgres); this package only names the buckets.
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
