import type { LoadedDatasource } from '@noesis/query-engine';
import { DatasourceConfig, DatasourceSummary } from '@noesis/shared';

/**
 * Structural view of the service-role Supabase client used by this feature. The generated DB
 * types predate the Phase 2 migrations (config_version etc.), so rows are typed here.
 */
export interface DbError {
  code?: string;
  message?: string;
}
export interface DbResult {
  data: unknown;
  error: DbError | null;
  count?: number | null;
}
export interface Query extends PromiseLike<DbResult> {
  select(columns?: string, opts?: unknown): Query;
  insert(values: unknown): Query;
  update(values: unknown): Query;
  delete(): Query;
  eq(col: string, v: unknown): Query;
  order(col: string, opts?: unknown): Query;
  limit(n: number): Query;
  maybeSingle(): PromiseLike<DbResult>;
  single(): PromiseLike<DbResult>;
}
export interface Db {
  from(table: string): Query;
}

export interface DatasourceRow {
  id: string;
  workspace_id: string;
  name: string;
  type: 'postgres' | 'mysql' | 'mssql' | 'demo';
  status: 'pending' | 'active' | 'error';
  config: unknown;
  secret_ciphertext: string | null;
  secret_key_version: number | null;
  config_version: number;
  last_tested_at: string | null;
  last_error: string | null;
}

export const DATASOURCE_COLUMNS =
  'id, workspace_id, name, type, status, config, secret_ciphertext, secret_key_version, config_version, last_tested_at, last_error';

/** Maps a row to the public summary. Never includes the ciphertext. */
export function rowToSummary(row: DatasourceRow): DatasourceSummary {
  return DatasourceSummary.parse({
    id: row.id,
    workspaceId: row.workspace_id,
    name: row.name,
    config: row.config,
    status: row.status,
    lastTestedAt: row.last_tested_at ? new Date(row.last_tested_at).toISOString() : null,
    lastErrorCode: row.last_error,
    hasSecret: row.secret_ciphertext !== null,
    configVersion: row.config_version,
  });
}

export function rowToLoaded(row: DatasourceRow): LoadedDatasource {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    type: row.type,
    config: DatasourceConfig.parse(row.config),
    configVersion: row.config_version,
    status: row.status,
    secretCiphertext: row.secret_ciphertext,
    secretKeyVersion: row.secret_key_version,
  };
}

const ROLE_RANK = { owner: 0, admin: 1, editor: 2, viewer: 3 } as const;
export type Role = keyof typeof ROLE_RANK;

export function roleAtLeast(role: unknown, min: Role): boolean {
  return typeof role === 'string' && role in ROLE_RANK && ROLE_RANK[role as Role] <= ROLE_RANK[min];
}
