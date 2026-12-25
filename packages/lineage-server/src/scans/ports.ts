import { createHash } from 'node:crypto';
import { withUserRls } from '@noesis/db/rls';
import { createServiceSupabase } from '@noesis/db/service';
import { DATASOURCE_COLUMNS, type DatasourceRow } from '@noesis/query-engine/datasources';
import { getConnector } from '@noesis/query-engine/connectors';
import { readCatalog } from '@noesis/query-engine/catalog';
import type { EntitlementTx } from '../entitlements';
import { logEvent } from '../http';

export const SCAN_BUCKET = 'noesis-lineage';

/** The slice of a `pg` client the scan service uses (a `PoolClient` from `withUserRls` satisfies it). */
export type Tx = EntitlementTx;

/** Supabase Storage operations, service role, server only. Paths are always built by the service. */
export interface ScanStorage {
  upload(path: string, body: string): Promise<boolean>;
  signedDownloadUrl(path: string, seconds: number): Promise<string | null>;
  /** `upsert: false` makes the URL one-shot (imports); the parse function's own URL overwrites. */
  signedUploadUrl(
    path: string,
    opts: { upsert: boolean },
  ): Promise<{ url: string; token: string } | null>;
  /** Null when the object is missing; throws never. */
  download(path: string): Promise<Uint8Array | null>;
  remove(paths: string[]): Promise<boolean>;
  /** Objects directly under `prefix` (folders have no `created_at`). */
  list(
    prefix: string,
    limit: number,
    offset: number,
  ): Promise<{ name: string; createdAt: string | null }[] | null>;
}

export interface AuditEntry {
  workspaceId: string;
  actorId: string;
  action: string;
  targetId: string;
  metadata: Record<string, string | number | boolean | null>;
}

export interface ScanPorts {
  withRls: <T>(userId: string, fn: (tx: Tx) => Promise<T>) => Promise<T>;
  storage: ScanStorage;
  /** Loads a datasource by (id, workspace_id) with the service client; the caller has already verified membership. */
  loadDatasource: (workspaceId: string, id: string) => Promise<DatasourceRow | null | 'error'>;
  getConnector: typeof getConnector;
  readCatalog: typeof readCatalog;
  audit: (e: AuditEntry) => Promise<void>;
  /** Durable fixed-window per-user limiter (`noesis_rate_limit_hit`). Fails closed: false when unsure. */
  rateLimit: (
    bucket: string,
    userId: string,
    limit: number,
    windowSeconds: number,
  ) => Promise<boolean>;
  fetch: typeof fetch;
  env: Record<string, string | undefined>;
  now: () => Date;
  newId: () => string;
  log: typeof logEvent;
}

export function createServiceStorage(): ScanStorage {
  const bucket = () => createServiceSupabase().storage.from(SCAN_BUCKET);
  return {
    async upload(path, body) {
      const { error } = await bucket().upload(
        path,
        new Blob([body], { type: 'application/json' }),
        {
          contentType: 'application/json',
          upsert: true,
        },
      );
      return !error;
    },
    async signedDownloadUrl(path, seconds) {
      const { data, error } = await bucket().createSignedUrl(path, seconds);
      return error || !data ? null : data.signedUrl;
    },
    async signedUploadUrl(path, opts) {
      const { data, error } = await bucket().createSignedUploadUrl(path, { upsert: opts.upsert });
      return error || !data ? null : { url: data.signedUrl, token: data.token };
    },
    async download(path) {
      const { data, error } = await bucket().download(path);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
    async remove(paths) {
      if (paths.length === 0) return true;
      const { error } = await bucket().remove(paths);
      return !error;
    },
    async list(prefix, limit, offset) {
      const { data, error } = await bucket().list(prefix, { limit, offset });
      if (error || !data) return null;
      return data.map((d) => ({
        name: d.name,
        createdAt: (d as { created_at?: string | null }).created_at ?? null,
      }));
    },
  };
}

export function createDefaultScanPorts(): ScanPorts {
  return {
    withRls: (userId, fn) => withUserRls(userId, fn),
    storage: createServiceStorage(),
    async loadDatasource(workspaceId, id) {
      const { data, error } = await createServiceSupabase()
        .from('noesis_datasources')
        .select(DATASOURCE_COLUMNS)
        .eq('id', id)
        .eq('workspace_id', workspaceId)
        .maybeSingle();
      if (error) return 'error';
      return data ?? null;
    },
    getConnector,
    readCatalog,
    async audit(e) {
      try {
        const { error } = await createServiceSupabase().from('noesis_audit_log').insert({
          workspace_id: e.workspaceId,
          actor_id: e.actorId,
          action: e.action,
          target_type: 'lineage_scan',
          target_id: e.targetId,
          metadata: e.metadata,
        });
        if (error)
          logEvent({
            requestId: e.targetId,
            route: 'scans',
            userId: e.actorId,
            event: 'audit_failed',
          });
      } catch {
        // an audit failure never fails the request
        logEvent({
          requestId: e.targetId,
          route: 'scans',
          userId: e.actorId,
          event: 'audit_failed',
        });
      }
    },
    async rateLimit(bucket, userId, limit, windowSeconds) {
      const key = createHash('sha256').update(`${bucket}:u:${userId}`).digest('hex');
      try {
        const { data, error } = await createServiceSupabase().rpc('noesis_rate_limit_hit', {
          p_keys: [key],
          p_limits: [limit],
          p_window_seconds: windowSeconds,
        });
        const row = Array.isArray(data) ? data[0] : null;
        return !error && !!row && row.allowed === true;
      } catch {
        return false;
      }
    },
    fetch: (input, init) => fetch(input, init),
    env: process.env,
    now: () => new Date(),
    newId: () => crypto.randomUUID(),
    log: logEvent,
  };
}
