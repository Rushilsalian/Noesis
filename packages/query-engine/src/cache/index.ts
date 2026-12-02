import { createHash } from 'node:crypto';
import { QueryResult } from '@noesis/shared';
import type { Dialect } from '../types';

export const CACHE_KEY_VERSION = 1;
export const MAX_CACHE_BYTES = 1024 * 1024;
export const PURGE_ONE_IN = 50;
export const PURGE_BATCH = 200;

/** Deterministic JSON: object keys sorted, undefined dropped. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'null';
  }
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v)).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

export interface CacheKeyInput {
  datasourceId: string;
  datasourceConfigVersion: number;
  datasetId: string;
  datasetVersion: number;
  dialect: Dialect;
  sql: string;
  /** Includes the tenant value, so keys are per-tenant. Only the hash is stored. */
  params: readonly unknown[];
}

export function buildCacheKey(i: CacheKeyInput): string {
  return createHash('sha256')
    .update(canonicalJson({ v: CACHE_KEY_VERSION, ...i }))
    .digest('hex');
}

/** The cached part of a result (cache status and duration are per-request). */
export const CachedPayload = QueryResult.omit({ cache: true, durationMs: true });
export type CachedPayload = typeof CachedPayload._output;

export interface CacheEntry {
  key: string;
  workspaceId: string;
  datasetId: string;
  datasourceId: string;
  payload: CachedPayload;
  byteSize: number;
  expiresAt: Date;
}

export interface CacheStore {
  /** Must filter `cache_key = key and workspace_id = workspaceId and expires_at > now()`. */
  get(key: string, workspaceId: string): Promise<unknown | null>;
  put(entry: CacheEntry): Promise<void>;
  /** Deletes at most `limit` expired rows. */
  purgeExpired(limit: number): Promise<void>;
}

/** Serialised size, or null when the result must not be cached (> 1 MB). */
export function cacheableSize(payload: CachedPayload): number | null {
  const size = Buffer.byteLength(JSON.stringify(payload), 'utf8');
  return size <= MAX_CACHE_BYTES ? size : null;
}

export function parseCached(raw: unknown): CachedPayload | null {
  const parsed = CachedPayload.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
