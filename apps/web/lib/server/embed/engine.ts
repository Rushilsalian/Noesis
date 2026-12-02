import { after } from 'next/server';
import { type TableRef } from '@noesis/shared';
import {
  type CacheEntry,
  type EngineStore,
  type GetConnector,
  type LoadedDatasource,
  type QueryLogEntry,
  type RunDeps,
} from '@noesis/query-engine';
import { getConnector } from '@noesis/query-engine/connectors';
import { createVerifySource, introspectSchema } from '@noesis/query-engine/introspect';
import type { Json } from '@noesis/db/types';
import { getDb, type Db } from '../db';
import { logEvent } from '../http';
import { DATASOURCE_COLUMNS, rowToLoaded } from '../datasources/store';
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
  /** Introspected `data_type` per column of the table, or null when the table is not visible. */
  columnTypes?: (
    ds: LoadedDatasource,
    source: TableRef,
  ) => Promise<Map<string, string> | null>;
}

let hooks: EmbedEngineHooks = {
  getConnector,
  verifySource: createVerifySource(getConnector),
  columnTypes: async (ds, source) => {
    const connector = await getConnector(ds);
    const res = await introspectSchema(connector, {
      type: ds.type,
      schema: source.schema,
      table: source.table,
      ...(ds.config.type === 'mysql' ? { database: ds.config.database } : {}),
    });
    const t = res.tables.find((x) => x.schema === source.schema && x.name === source.table);
    return t ? new Map(t.columns.map((c) => [c.name, c.dataType])) : null;
  },
};

export function configureEmbedEngine(next: EmbedEngineHooks): void {
  hooks = next;
}
export function getEngineHooks(): EmbedEngineHooks {
  return hooks;
}

export async function loadDatasource(
  db: Db,
  id: string,
  workspaceId: string,
): Promise<LoadedDatasource | null> {
  const { data } = await db
    .from('noesis_datasources')
    .select(DATASOURCE_COLUMNS)
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .maybeSingle();
  return data ? rowToLoaded(data) : null;
}

export function createStore(db: Db): EngineStore {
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
      return data?.result ?? null;
    },
    async put(e: CacheEntry) {
      await db.from('noesis_query_cache').upsert(
        {
          cache_key: e.key,
          workspace_id: e.workspaceId,
          dataset_id: e.datasetId,
          datasource_id: e.datasourceId,
          result: e.payload as unknown as NonNullable<Json>,
          row_count: e.payload.rowCount,
          byte_size: e.byteSize,
          expires_at: e.expiresAt.toISOString(),
        },
        { onConflict: 'cache_key' },
      );
    },
    async purgeExpired(limit) {
      await db.rpc('noesis_purge_query_cache', { p_limit: limit });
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

/** Persists the query log row and usage event (ids, counts and hashes only; error codes only). */
export async function writeQueryLog(
  db: Db,
  e: QueryLogEntry,
  usageExtra: Record<string, string | number | boolean> = {},
): Promise<void> {
  const log = await db.from('noesis_query_log').insert({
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
  if (log.error) {
    logEvent({ requestId: e.requestId, route: 'query-log', event: 'query_log_failed', pgCode: log.error.code });
  }
  const usage = await db.from('noesis_usage_events').insert({
    workspace_id: e.workspaceId,
    event_type: `query.${e.source}`,
    quantity: 1,
    metadata: { cacheHit: e.cacheHit, datasetId: e.datasetId, ...usageExtra },
  });
  if (usage.error) {
    logEvent({ requestId: e.requestId, route: 'query-log', event: 'usage_event_failed', pgCode: usage.error.code });
  }
}

export function createRunDeps(db: Db = getDb()): RunDeps {
  return {
    store: createStore(db),
    getConnector: (ds) => hooks.getConnector(ds),
    tenantHashSecret: process.env.NOESIS_TENANT_HASH_SECRET,
    after: scheduleAfter,
    onLog: (entry) => scheduleAfter(() => writeQueryLog(db, entry)),
  };
}
