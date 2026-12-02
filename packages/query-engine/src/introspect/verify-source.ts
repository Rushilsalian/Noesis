import type { TableRef } from '@noesis/shared';
import type { GetConnector, LoadedDatasource } from '../types';
import { introspectSchema } from './introspect';

export type VerifySourceResult = { ok: true } | { ok: false; missing: string[] };

/**
 * Builds the `verifySource` hook for the dataset routes: checks that the table (or view) exists
 * and that every column is present, using a targeted bound-parameter introspection query.
 * Returns `missing: ['*']` when the table itself is missing or not visible to the datasource
 * user. For `demo` only the two allow-listed tables can ever be found.
 */
export function createVerifySource(getConnector: GetConnector) {
  return async function verifySource(
    ds: LoadedDatasource,
    source: TableRef,
    columns: string[],
  ): Promise<VerifySourceResult> {
    const connector = await getConnector(ds);
    const res = await introspectSchema(connector, {
      type: ds.type,
      schema: source.schema,
      table: source.table,
      ...(ds.config.type === 'mysql' ? { database: ds.config.database } : {}),
    });
    const table = res.tables.find((t) => t.schema === source.schema && t.name === source.table);
    if (!table) return { ok: false, missing: ['*'] };
    const have = new Set(table.columns.map((c) => c.name));
    const missing = [...new Set(columns)].filter((c) => !have.has(c));
    return missing.length === 0 ? { ok: true } : { ok: false, missing };
  };
}
