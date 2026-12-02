import {
  dialectOf,
  type Connector,
  type GetConnector,
  type LoadedDatasource,
  type TenantScope,
} from '../types';
import { TENANT_LIST_CAP } from '@noesis/shared';
import type {
  CacheMode,
  DashboardFilter,
  DashboardFilterValues,
  Dataset,
  QueryResult,
  QuerySpec,
} from '@noesis/shared';
import {
  buildCacheKey,
  cacheableSize,
  parseCached,
  PURGE_BATCH,
  PURGE_ONE_IN,
  type CacheStore,
  type CachedPayload,
} from '../cache';
import { compileQuery, compileTenantList } from '../compiler';
import { hashTenant, logLine, sqlHash, type LogStatus, type QueryLogEntry } from '../log';
import { assertEmbeddable, assertScopeAllowed } from '../tenant';
import {
  assertDatasetSourceAllowed,
  QueryEngineError,
  resolveDashboardFilters,
  toEngineError,
} from '../validate';
import { normalizeRows } from './normalize';

export { normalizeCell, normalizeRows } from './normalize';

export const DEFAULT_TIMEOUT_MS = 10_000;
export const ABORT_GRACE_MS = 2_000;

/** Persistence port; the web app implements it with the service-role client. */
export interface EngineStore extends CacheStore {
  loadDataset(id: string, workspaceId: string): Promise<Dataset | null>;
  loadDatasource(id: string, workspaceId: string): Promise<LoadedDatasource | null>;
}

export interface RunDeps {
  store: EngineStore;
  getConnector: GetConnector;
  /** Called exactly once per run (success or failure) with counts and hashes only. */
  onLog?: (entry: QueryLogEntry) => void;
  /** HMAC secret for tenant hashes (NOESIS_TENANT_HASH_SECRET). */
  tenantHashSecret?: string | undefined;
  /** Schedules work after the response is sent (cache write and purge). Inline when absent. */
  after?: (fn: () => Promise<void>) => void;
  timeoutMs?: number;
  now?: () => number;
  random?: () => number;
}

interface RunInputBase {
  workspaceId: string;
  spec: QuerySpec;
  filterValues?: DashboardFilterValues | undefined;
  dashboardFilters?: readonly DashboardFilter[];
  /** Filter ids (token-fixed) for which an empty multi_select matches nothing. */
  emptyMeansNone?: ReadonlySet<string>;
  cache: CacheMode;
  requestId: string;
  dashboardId?: string;
  chartId?: string;
}

/** The embed path can only supply a concrete tenant; `console_all` is console-only. */
export type RunQueryInput =
  | (RunInputBase & { source: 'console'; scope: TenantScope })
  | (RunInputBase & { source: 'embed'; scope: Extract<TenantScope, { kind: 'tenant' }> });

function withDeadline<T>(p: Promise<T>, ms: number, ac: AbortController): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      ac.abort();
      reject(new QueryEngineError('query_timeout'));
    }, ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(timer);
        reject(e instanceof Error || typeof e === 'object' ? e : new Error('failed'));
      },
    );
  });
}

export async function runQuery(deps: RunDeps, input: RunQueryInput): Promise<QueryResult> {
  const now = deps.now ?? Date.now;
  const started = now();
  const log: QueryLogEntry = {
    requestId: input.requestId,
    workspaceId: input.workspaceId,
    datasetId: input.spec.datasetId,
    datasourceId: null,
    dashboardId: input.dashboardId ?? null,
    chartId: input.chartId ?? null,
    source: input.source,
    dialect: null,
    status: 'error',
    rowCount: null,
    latencyMs: 0,
    cacheHit: false,
    cache: null,
    sqlHash: null,
    tenantValueHash: null,
    errorCode: null,
  };
  const finish = (status: LogStatus): void => {
    log.status = status;
    log.latencyMs = Math.max(0, now() - started);
    try {
      deps.onLog?.(log);
    } catch {
      /* logging must never fail a query */
    }
    console.info(logLine(log));
  };

  try {
    assertScopeAllowed(input.source, input.scope);
    if (input.scope.kind === 'tenant') {
      log.tenantValueHash = hashTenant(deps.tenantHashSecret, input.scope.value);
    }

    const dataset = await deps.store.loadDataset(input.spec.datasetId, input.workspaceId);
    if (!dataset) throw new QueryEngineError('not_found');
    const datasource = await deps.store.loadDatasource(dataset.datasourceId, input.workspaceId);
    if (!datasource) throw new QueryEngineError('not_found');
    log.datasourceId = datasource.id;
    if (datasource.status !== 'active') throw new QueryEngineError('datasource_inactive');

    // Demo datasources may only serve the two demo tables (checked before any compile).
    assertDatasetSourceAllowed(datasource.type, dataset.source);
    if (input.source === 'embed') assertEmbeddable(dataset);

    const dialect = dialectOf(datasource.type);
    log.dialect = dialect;
    const spec = resolveDashboardFilters(
      input.spec,
      input.dashboardFilters ?? [],
      input.filterValues,
      input.emptyMeansNone,
    );
    const compiled = compileQuery({ spec, dataset, dialect, scope: input.scope });
    log.sqlHash = sqlHash(compiled.sql);

    const key = buildCacheKey({
      datasourceId: datasource.id,
      datasourceConfigVersion: datasource.configVersion,
      datasetId: dataset.id,
      datasetVersion: dataset.version,
      dialect,
      sql: compiled.sql,
      params: compiled.parameters,
    });

    if (input.cache === 'default' && dataset.cacheTtlSeconds > 0) {
      const raw = await deps.store.get(key, input.workspaceId).catch(() => null);
      const hit = raw === null ? null : parseCached(raw);
      if (hit) {
        log.cacheHit = true;
        log.cache = 'hit';
        log.rowCount = hit.rowCount;
        finish('cache_hit');
        return { ...hit, cache: 'hit', durationMs: Math.max(0, now() - started) };
      }
    }

    const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    let connector: Connector;
    try {
      connector = await deps.getConnector(datasource);
    } catch (e) {
      throw toEngineError(e, 'datasource_unreachable');
    }

    const ac = new AbortController();
    let raw;
    try {
      raw = await withDeadline(
        connector.execute(
          { sql: compiled.sql, parameters: compiled.parameters },
          { timeoutMs, maxRows: compiled.limit + 1, signal: ac.signal },
        ),
        timeoutMs + ABORT_GRACE_MS,
        ac,
      );
    } catch (e) {
      throw toEngineError(e, 'query_failed');
    }

    const truncated = raw.truncated || raw.rows.length > compiled.limit;
    const rows = normalizeRows(raw.rows.slice(0, compiled.limit), compiled.columns);
    const payload: CachedPayload = {
      columns: compiled.columns,
      rows,
      rowCount: rows.length,
      truncated,
    };
    const cacheState = input.cache === 'bypass' ? 'bypass' : 'miss';
    log.cache = cacheState;
    log.rowCount = rows.length;

    if (dataset.cacheTtlSeconds > 0) {
      const size = cacheableSize(payload);
      if (size !== null) {
        const entry = {
          key,
          workspaceId: input.workspaceId,
          datasetId: dataset.id,
          datasourceId: datasource.id,
          payload,
          byteSize: size,
          expiresAt: new Date(now() + dataset.cacheTtlSeconds * 1000),
        };
        const persist = async (): Promise<void> => {
          try {
            await deps.store.put(entry);
            if ((deps.random ?? Math.random)() < 1 / PURGE_ONE_IN) {
              await deps.store.purgeExpired(PURGE_BATCH);
            }
          } catch {
            /* cache failures never fail a query */
          }
        };
        // Off the response path when the host supports it (Next.js after()); inline otherwise.
        if (deps.after) deps.after(persist);
        else await persist();
      }
    }

    finish('ok');
    return { ...payload, cache: cacheState, durationMs: Math.max(0, now() - started) };
  } catch (e) {
    const err = toEngineError(e, 'internal');
    log.errorCode = err.code;
    finish(err.code === 'query_timeout' ? 'timeout' : 'error');
    throw err;
  }
}

/**
 * Distinct tenant values for the console preview picker (cap 100). Not logged.
 * Console-only: the caller has already verified editor access.
 */
export async function listTenantValues(
  deps: Pick<RunDeps, 'store' | 'getConnector' | 'timeoutMs'>,
  input: { workspaceId: string; datasetId: string },
): Promise<(string | number)[]> {
  const dataset = await deps.store.loadDataset(input.datasetId, input.workspaceId);
  if (!dataset) throw new QueryEngineError('not_found');
  const datasource = await deps.store.loadDatasource(dataset.datasourceId, input.workspaceId);
  if (!datasource) throw new QueryEngineError('not_found');
  if (datasource.status !== 'active') throw new QueryEngineError('datasource_inactive');
  assertDatasetSourceAllowed(datasource.type, dataset.source);
  const compiled = compileTenantList(dataset, dialectOf(datasource.type));
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let connector: Connector;
  try {
    connector = await deps.getConnector(datasource);
  } catch (e) {
    throw toEngineError(e, 'datasource_unreachable');
  }
  const ac = new AbortController();
  try {
    const raw = await withDeadline(
      connector.execute(compiled, { timeoutMs, maxRows: TENANT_LIST_CAP, signal: ac.signal }),
      timeoutMs + ABORT_GRACE_MS,
      ac,
    );
    const out: (string | number)[] = [];
    for (const r of raw.rows.slice(0, TENANT_LIST_CAP)) {
      const v = r[0];
      if (typeof v === 'number') out.push(v);
      else if (typeof v === 'bigint') out.push(Number(v));
      else if (typeof v === 'string') out.push(v);
    }
    return out;
  } catch (e) {
    throw toEngineError(e, 'query_failed');
  }
}
