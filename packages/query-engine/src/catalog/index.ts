import { DatasourceError } from '../connectors/errors';
import type { Connector } from '../types';
import { readMssqlCatalog } from './mssql';
import { readMysqlCatalog } from './mysql';
import { readPostgresCatalog } from './postgres';
import { readSnowflakeCatalog } from './snowflake';
import {
  CATALOG_MAX_BYTES,
  CATALOG_MAX_MODULES,
  CATALOG_ROW_CAP,
  CATALOG_STATEMENT_TIMEOUT_MS,
  CATALOG_TOTAL_BUDGET_MS,
  CatalogReadError,
  type CatalogReader,
  type CatalogRunner,
  type HostedCatalogSnapshot,
  type Row,
} from './types';

export * from './types';
export { readPostgresCatalog } from './postgres';
export { readMysqlCatalog } from './mysql';
export { readMssqlCatalog } from './mssql';
export { readSnowflakeCatalog } from './snowflake';

export const HOSTED_CATALOG_DIALECTS = ['postgres', 'mysql', 'mssql', 'snowflake'] as const;
export type HostedCatalogDialect = (typeof HOSTED_CATALOG_DIALECTS)[number];

export function isHostedCatalogDialect(v: string): v is HostedCatalogDialect {
  return (HOSTED_CATALOG_DIALECTS as readonly string[]).includes(v);
}

/**
 * Wraps a connector as a catalog runner. Each statement goes through `connector.execute`, so it runs in the
 * connector's non-persisting read-only transaction (rule 9), with at most 15 s of statement time and never past
 * the 35 s total budget (counted from `startedAt` when given, so connector setup is included). The catalog row cap replaces the connectors' 5,000-row query cap for this path only.
 */
export function createCatalogRunner(
  connector: Connector,
  opts: { now?: () => number; startedAt?: number; totalBudgetMs?: number; statementTimeoutMs?: number; rowCap?: number } = {},
): CatalogRunner {
  const now = opts.now ?? Date.now;
  const started = opts.startedAt ?? now();
  const total = opts.totalBudgetMs ?? CATALOG_TOTAL_BUDGET_MS;
  const perStatement = opts.statementTimeoutMs ?? CATALOG_STATEMENT_TIMEOUT_MS;
  const rowCap = opts.rowCap ?? CATALOG_ROW_CAP;
  return {
    async run(sql: string, params: readonly unknown[] = []): Promise<Row[]> {
      const remaining = total - (now() - started);
      if (remaining < 500) throw new CatalogReadError('catalog_timeout');
      try {
        const res = await connector.execute(
          { sql, parameters: params },
          { timeoutMs: Math.min(perStatement, remaining), maxRows: rowCap },
        );
        if (res.truncated) throw new CatalogReadError('catalog_too_large');
        return res.rows;
      } catch (e) {
        if (e instanceof CatalogReadError) throw e;
        if (e instanceof DatasourceError) {
          throw new CatalogReadError(e.code === 'query_timeout' ? 'catalog_timeout' : e.code);
        }
        throw new CatalogReadError('internal');
      }
    },
  };
}

const READERS: Record<HostedCatalogDialect, CatalogReader> = {
  postgres: readPostgresCatalog,
  mysql: readMysqlCatalog,
  mssql: readMssqlCatalog,
  snowflake: readSnowflakeCatalog,
};

export interface ReadCatalogResult {
  snapshot: HostedCatalogSnapshot;
  /** Serialised snapshot (UTF-8), at most 20 MiB. */
  json: string;
  bytes: number;
  objectCount: number;
  moduleCount: number;
}

/** Reads, caps, validates and serialises a catalog snapshot for a hosted scan. */
export async function readCatalog(
  connector: Connector,
  dialect: HostedCatalogDialect,
  opts: { schemas?: readonly string[]; maxObjects: number; runner?: CatalogRunner },
): Promise<ReadCatalogResult> {
  const runner = opts.runner ?? createCatalogRunner(connector);
  const snapshot = await READERS[dialect](runner, { schemas: opts.schemas ?? [], maxObjects: opts.maxObjects });
  const moduleCount = snapshot.modules.length + ('triggers' in snapshot ? snapshot.triggers.length : 0);
  if (moduleCount > CATALOG_MAX_MODULES) throw new CatalogReadError('catalog_too_large');
  const json = JSON.stringify(snapshot);
  const bytes = Buffer.byteLength(json, 'utf8');
  if (bytes > CATALOG_MAX_BYTES) throw new CatalogReadError('catalog_too_large');
  return { snapshot, json, bytes, objectCount: snapshot.objects.length, moduleCount };
}
