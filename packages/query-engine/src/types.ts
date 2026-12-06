import type { DatasourceConfig, DatasourceType } from '@noesis/shared';

export type Dialect = 'postgres' | 'mysql' | 'mssql' | 'bigquery' | 'snowflake' | 'clickhouse';

/** `demo` compiles and executes as postgres. */
export function dialectOf(type: DatasourceType): Dialect {
  return type === 'demo' ? 'postgres' : type;
}

/** A compiled statement; values are only ever in `parameters`. */
export interface CompiledQuery {
  sql: string;
  parameters: readonly unknown[];
}

export interface ExecuteOptions {
  timeoutMs: number;
  /** Maximum rows to return; connectors stop reading beyond this. */
  maxRows: number;
  signal?: AbortSignal;
}

export interface RawResult {
  /** Column names in select order. */
  columns: string[];
  rows: unknown[][];
  /** True when more rows than `maxRows` were available. */
  truncated: boolean;
}

export interface Connector {
  readonly dialect: Dialect;
  execute(q: CompiledQuery, o: ExecuteOptions): Promise<RawResult>;
}

/** Datasource row as loaded server-side (secret still encrypted; never leaves the engine). */
export interface LoadedDatasource {
  id: string;
  workspaceId: string;
  type: DatasourceType;
  config: DatasourceConfig;
  configVersion: number;
  status: 'pending' | 'active' | 'error';
  secretCiphertext: string | null;
  secretKeyVersion: number | null;
}

export type GetConnector = (ds: LoadedDatasource) => Promise<Connector>;

/**
 * Tenant scope. `tenant` comes from a verified token (Phase 3) or a console preview pick;
 * `console_all` is created only by console routes and never accepted by the embed path.
 */
export type TenantScope =
  | { kind: 'tenant'; value: string | number }
  | { kind: 'console_all' };

export type QuerySource = 'console' | 'embed';
