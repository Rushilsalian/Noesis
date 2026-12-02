import { Dashboard, type Dataset } from '@noesis/shared';
import type { LoadedDatasource } from '@noesis/query-engine';
import type { Db } from '../db';
import { DATASET_COLUMNS, rowToDataset } from './mappers';
import { tenantTypeIssue } from './tenant-type';

/**
 * Dataset ids used by the published (frozen) specs of a workspace, or null when they could not
 * be read. An unreadable published spec counts as "uses everything unknown": callers fail closed.
 */
export async function publishedDatasetIds(db: Db, workspaceId: string): Promise<Set<string> | null> {
  const { data, error } = await db
    .from('noesis_dashboards')
    .select('published_spec')
    .eq('workspace_id', workspaceId)
    .eq('status', 'published');
  if (error) return null;
  const ids = new Set<string>();
  for (const row of Array.isArray(data) ? data : []) {
    const spec = Dashboard.safeParse(row.published_spec);
    if (!spec.success) return null;
    spec.data.charts.forEach((c) => ids.add(c.datasetId));
    spec.data.filters.forEach((f) => f.targets.forEach((t) => ids.add(t.datasetId)));
  }
  return ids;
}

/**
 * Strict tenant-type recheck of every embeddable dataset of `ds` that a published dashboard uses.
 * Used after a datasource passes its connection test (the config may now point at a different
 * database). Unverifiable counts as a problem (fail closed). `ds` is treated as active: the
 * caller has just tested it.
 */
export async function datasourceHasTenantTypeProblem(db: Db, ds: LoadedDatasource): Promise<boolean> {
  const used = await publishedDatasetIds(db, ds.workspaceId);
  if (used === null) return true;
  if (used.size === 0) return false;
  const { data, error } = await db
    .from('noesis_datasets')
    .select(DATASET_COLUMNS)
    .eq('workspace_id', ds.workspaceId)
    .eq('datasource_id', ds.id)
    .eq('embeddable', true);
  if (error) return true;
  for (const row of Array.isArray(data) ? data : []) {
    const d: Dataset | null = rowToDataset(row);
    if (!d || !used.has(d.id)) continue;
    if (await tenantTypeIssue({ ...ds, status: 'active' }, d, true)) return true;
  }
  return false;
}
