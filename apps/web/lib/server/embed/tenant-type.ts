import { dialectOf, tenantColumnTypeMatches } from '@noesis/query-engine';
import type { TableRef } from '@noesis/shared';
import type { LoadedDatasource } from '@noesis/query-engine';
import type { Detail } from './result';
import { getEngineHooks } from './engine';

interface TenantTyped {
  source: TableRef;
  embeddable: boolean;
  tenantColumn: string | null;
  tenantColumnType: 'string' | 'integer' | 'uuid' | null;
}

/**
 * Compares the declared tenant column type with the real (introspected) column type. A mismatch
 * is a tenant-isolation risk (MySQL compares `'12abc' = 12` as true). Returns an issue, or null
 * when the dataset is fine or not subject to the check.
 *
 * `strict` (publish): an unreachable or inactive datasource is itself an issue, never a pass.
 * Non-strict (save): an inactive datasource is skipped, publish re-checks.
 */
export async function tenantTypeIssue(
  ds: LoadedDatasource,
  d: TenantTyped,
  strict: boolean,
): Promise<Detail | null> {
  if (!d.embeddable || d.tenantColumn === null || d.tenantColumnType === null) return null;
  const columnTypes = getEngineHooks().columnTypes;
  if (!columnTypes) return null;
  const unverified: Detail = { path: 'tenantColumn', message: 'Could not verify the tenant column type' };
  if (ds.status !== 'active') return strict ? unverified : null;
  let types: Map<string, string> | null;
  try {
    types = await columnTypes(ds, d.source);
  } catch {
    return unverified;
  }
  const actual = types?.get(d.tenantColumn);
  if (actual === undefined) return unverified;
  return tenantColumnTypeMatches(dialectOf(ds.type), d.tenantColumnType, actual)
    ? null
    : { path: 'tenantColumnType', message: 'The tenant column type does not match the column in the database' };
}
