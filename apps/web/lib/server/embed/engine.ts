import { after } from 'next/server';
import {
  DatasourceConfig,
  type TableRef,
} from '@noesis/shared';
import {
  type CacheEntry,
  type EngineStore,
  type GetConnector,
  type LoadedDatasource,
  type QueryLogEntry,
  type RunDeps,
} from '@noesis/query-engine';
import { getConnector } from '@noesis/query-engine/connectors';
import { createVerifySource } from '@noesis/query-engine/introspect';
import { getEmbedDb, type EmbedDb } from './db';
import { DATASET_COLUMNS, rowToDataset } from './mappers';

/**
 * Engine hooks: `getConnector` (decrypt + SSRF guard + pooled driver) and `verifySource`
 * (introspection). Defaults are the real implementations; tests override via `configureEmbedEngine`.
 */
export interface EmbedEngineHooks {
  getConnector: GetConnector;
  /** Returns the names of columns missing from the table (or ['*'] if the table is missing). */
  verifySource?: (
    ds: LoadedDatasource,
    source: TableRef,
    columns: string[],
  ) => Promise<{ ok: true } | { ok: false; missing: string[] }>;
}

let hooks: EmbedEngineHooks = {
  getConnector,
  verifySource: createVerifySource(getConnector),
};

export function configureEmbedEngine(next: EmbedEngineHooks): void {
  hooks = next;
}
export function getEngineHooks(): EmbedEngineHooks {
  return hooks;
}

export async function loadDatasource(
  db: EmbedDb,
  id: string,
  workspaceId: string,
): Promise<LoadedDatasource | null> {
  const { data } = await db
    .from('noesis_datasources')
    .select('id, workspace_id, type, status, config, config_version, secret_ciphertext, secret_key_version')
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .maybeSingle();
  const r = data as Record<string, unknown> | null;
  if (!r) return null;
  const config = DatasourceConfig.safeParse({ ...(r.config as object), type: r.type });
  if (!config.success) return null;
  return {
    id: String(r.id),
    workspaceId: String(r.workspace_id),
    type: config.data.type,
    config: config.data,
    configVersion: Number(r.config_version),
    status: r.status as LoadedDatasource['status'],
    secretCiphertext: (r.secret_ciphertext as string | null) ?? null,
    secretKeyVersion: (r.secret_key_version as number | null) ?? null,
  };
}

export function createStore(db: EmbedDb): EngineStore {
  return {
    async loadDataset(id, workspaceId) {
      const { data } = await db
        .from('noesis_datasets')
        .select(DATASET_COLUMNS)
        .eq('id', id)
        .eq('workspace_id', workspaceId)
        .maybeSingle();
      return data ? rowToDataset(data) : null;
    },
    loadDatasource: (id, workspaceId) => loadDatasource(db, id, workspaceId),
    async get(key, workspaceId) {
      const { data } = await db
        .from('noesis_query_cache')
        .select('result')
        .eq('cache_key', key)
        .eq('workspace_id', workspaceId)
        .gt('expires_at', new Date().toISOString())
        .maybeSingle();
      return (data as { result?: unknown } | null)?.result ?? null;
    },
    async put(e: CacheEntry) {
      await db.from('noesis_query_cache').upsert(
        {
          cache_key: e.key,
          workspace_id: e.workspaceId,
          dataset_id: e.datasetId,
          datasource_id: e.datasourceId,
          result: e.payload,
          row_count: e.payload.rowCount,
          byte_size: e.byteSize,
          expires_at: e.expiresAt.toISOString(),
        },
        { onConflict: 'cache_key' },
      );
    },
    async purgeExpired(limit) {
      const { data } = await db
        .from('noesis_query_cache')
        .select('cache_key')
        .lt('expires_at', new Date().toISOString())
        .limit(limit);
      const keys = ((data as { cache_key: string }[] | null) ?? []).map((r) => r.cache_key);
      if (keys.length > 0) await db.from('noesis_query_cache').delete().in('cache_key', keys);
    },
  };
}

/** Runs work after the response; falls back to fire-and-forget outside a request scope. */
export function scheduleAfter(fn: () => Promise<void>): void {
  const safe = async (): Promise<void> => {
    try {
      await fn();
    } catch {
      console.error(JSON.stringify({ event: 'after_task_failed' }));
    }
  };
  try {
    after(safe);
  } catch {
    void safe();
  }
}

/** Persists the query log row and usage event (ids, counts and hashes only). */
export async function writeQueryLog(db: EmbedDb, e: QueryLogEntry): Promise<void> {
  await db.from('noesis_query_log').insert({
    workspace_id: e.workspaceId,
    dataset_id: e.datasetId,
    datasource_id: e.datasourceId,
    dashboard_id: e.dashboardId,
    chart_id: e.chartId,
    tenant_value_hash: e.tenantValueHash,
    source: e.source,
    status: e.status,
    row_count: e.rowCount,
    latency_ms: e.latencyMs,
    error_code: e.errorCode,
    sql_hash: e.sqlHash,
  });
  await db.from('noesis_usage_events').insert({
    workspace_id: e.workspaceId,
    event_type: `query.${e.source}`,
    quantity: 1,
    metadata: { cacheHit: e.cacheHit, datasetId: e.datasetId },
  });
}

export function createRunDeps(db: EmbedDb = getEmbedDb()): RunDeps {
  return {
    store: createStore(db),
    getConnector: (ds) => hooks.getConnector(ds),
    tenantHashSecret: process.env.NOESIS_TENANT_HASH_SECRET,
    onLog: (entry) => scheduleAfter(() => writeQueryLog(db, entry)),
  };
}
