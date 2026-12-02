import { createHash, createHmac } from 'node:crypto';
import type { Dialect, QuerySource } from '../types';

export type LogStatus = 'ok' | 'error' | 'timeout' | 'cache_hit';

/** Counts, hashes and codes only: never SQL text, parameters, tenant values or rows. */
export interface QueryLogEntry {
  requestId: string;
  workspaceId: string;
  datasetId: string | null;
  datasourceId: string | null;
  dashboardId: string | null;
  chartId: string | null;
  source: QuerySource;
  dialect: Dialect | null;
  status: LogStatus;
  rowCount: number | null;
  latencyMs: number;
  cacheHit: boolean;
  cache: 'hit' | 'miss' | 'bypass' | null;
  sqlHash: string | null;
  tenantValueHash: string | null;
  errorCode: string | null;
}

export function sqlHash(sqlText: string): string {
  return createHash('sha256').update(sqlText, 'utf8').digest('hex');
}

/** HMAC-SHA256 of the tenant value; null when no secret is configured (never raw). */
export function hashTenant(secret: string | undefined, value: string | number): string | null {
  if (!secret) return null;
  return createHmac('sha256', secret).update(String(value), 'utf8').digest('hex');
}

/** Structured line for the platform log: no SQL text, params, tenant values or rows. */
export function logLine(e: QueryLogEntry): string {
  return JSON.stringify({
    event: 'query',
    requestId: e.requestId,
    workspaceId: e.workspaceId,
    datasetId: e.datasetId,
    dialect: e.dialect,
    sqlHash: e.sqlHash,
    rowCount: e.rowCount,
    latencyMs: e.latencyMs,
    cache: e.cache,
    errorCode: e.errorCode,
  });
}
