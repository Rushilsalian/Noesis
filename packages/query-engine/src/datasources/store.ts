// Type-only: erased at build time, so the service-role client is never bundled into this package.
// eslint-disable-next-line no-restricted-imports
import type { createServiceSupabase } from '@noesis/db/service';
import type { LoadedDatasource } from '../types';
import type { Tables } from '@noesis/db/types';
import { DatasourceConfig, DatasourceSummary } from '@noesis/shared';

/** Typed service-role client (generated types). Callers MUST check session and membership first. */
export type Db = ReturnType<typeof createServiceSupabase>;

/** The columns in DATASOURCE_COLUMNS. */
export type DatasourceRow = Pick<
  Tables<'noesis_datasources'>,
  | 'id'
  | 'workspace_id'
  | 'name'
  | 'type'
  | 'status'
  | 'config'
  | 'secret_ciphertext'
  | 'secret_key_version'
  | 'config_version'
  | 'last_tested_at'
  | 'last_error'
  | 'write_access_accepted'
>;

/** 'disabled' is never set by the app; to callers it is an unusable (error) datasource. */
const publicStatus = (s: DatasourceRow['status']): 'pending' | 'active' | 'error' => (s === 'disabled' ? 'error' : s);

export const DATASOURCE_COLUMNS =
  'id, workspace_id, name, type, status, config, secret_ciphertext, secret_key_version, config_version, last_tested_at, last_error, write_access_accepted';

/** Maps a row to the public summary. Never includes the ciphertext. */
export function rowToSummary(row: DatasourceRow): DatasourceSummary {
  return DatasourceSummary.parse({
    id: row.id,
    workspaceId: row.workspace_id,
    name: row.name,
    config: row.config,
    status: publicStatus(row.status),
    lastTestedAt: row.last_tested_at ? new Date(row.last_tested_at).toISOString() : null,
    lastErrorCode: row.last_error,
    hasSecret: row.secret_ciphertext !== null,
    configVersion: row.config_version,
    writeAccessAccepted: row.write_access_accepted,
  });
}

/** The single row -> LoadedDatasource mapping (null when the stored config no longer parses). */
export function rowToLoaded(
  row: Pick<
    DatasourceRow,
    'id' | 'workspace_id' | 'type' | 'status' | 'config' | 'config_version' | 'secret_ciphertext' | 'secret_key_version'
  >,
): LoadedDatasource | null {
  const config = DatasourceConfig.safeParse(
    typeof row.config === 'object' && row.config !== null ? { ...row.config, type: row.type } : row.config,
  );
  if (!config.success) return null;
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    type: config.data.type,
    config: config.data,
    configVersion: row.config_version,
    status: publicStatus(row.status),
    secretCiphertext: row.secret_ciphertext,
    secretKeyVersion: row.secret_key_version,
  };
}
