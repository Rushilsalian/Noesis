import {
  DashboardFilter,
  Dataset,
  QuerySpec,
  isDatasetSourceAllowed,
  type CreateDatasetRequest,
  type UpdateDatasetRequest,
} from '@noesis/shared';
import { QueryEngineError, filterTargetIssues, listTenantValues, validateQuery } from '@noesis/query-engine';
import { z } from 'zod';
import { getDb, type Db } from '../db';
import { DATASET_COLUMNS, datasetToRow, rowToDataset } from './mappers';
import { createRunDeps, getEngineHooks, loadDatasource } from './engine';
import { engineFail, fail, ok, requireRole, type Detail, type EResult } from './result';
import { DATASET_TENANTS_LIMIT, enforceRateLimit } from '../datasources/rate-limit';
import { tenantTypeIssue } from './tenant-type';
import { publishedDatasetIds } from './published-datasets';

/**
 * Charts and dashboard filters that would break under the new dataset shape, or `'error'` when
 * usage could not be read. `next === null` means the dataset is being deleted: any use blocks.
 * Re-validation uses the same `validateQuery` / `filterTargetIssues` the write paths use.
 */
async function usageConflicts(
  db: Db,
  workspaceId: string,
  datasetId: string,
  next: Dataset | null,
): Promise<Detail[] | 'error'> {
  const out: Detail[] = [];
  const charts = await db
    .from('noesis_charts')
    .select('id, query_spec')
    .eq('dataset_id', datasetId)
    .eq('workspace_id', workspaceId);
  if (charts.error) return 'error';
  for (const c of charts.data ?? []) {
    const path = `charts.${c.id}`;
    if (next === null) {
      out.push({ path, message: 'Chart uses this dataset' });
      continue;
    }
    const parsed = QuerySpec.safeParse(c.query_spec);
    if (!parsed.success) {
      out.push({ path, message: 'Chart query cannot be read' });
      continue;
    }
    try {
      validateQuery(parsed.data, next);
    } catch (e) {
      if (!(e instanceof QueryEngineError)) return 'error';
      out.push({ path, message: 'Chart uses a removed or changed field' });
      for (const d of e.details) out.push({ path: `${path}.${d.path}`, message: d.message });
    }
  }

  const dashes = await db.from('noesis_dashboards').select('id, filters').eq('workspace_id', workspaceId);
  if (dashes.error) return 'error';
  for (const d of dashes.data ?? []) {
    const filters = z.array(DashboardFilter).safeParse(d.filters);
    if (!filters.success) {
      out.push({ path: `dashboards.${d.id}`, message: 'Dashboard filters cannot be read' });
      continue;
    }
    // Only this dataset's targets are re-checked; other datasets are not under change.
    const mine = filters.data
      .map((f) => ({ ...f, targets: f.targets.filter((t) => t.datasetId === datasetId) }))
      .filter((f) => f.targets.length > 0);
    if (mine.length === 0) continue;
    const issues =
      next === null
        ? [{ path: '', message: 'Dashboard filter uses this dataset' }]
        : filterTargetIssues(mine, new Map([[datasetId, next]]));
    if (issues.length > 0) {
      out.push({ path: `dashboards.${d.id}`, message: 'Dashboard filter uses a removed or changed field' });
    }
  }
  return out;
}

async function checkSource(
  db: Db,
  workspaceId: string,
  datasourceId: string,
  d: Pick<Dataset, 'source' | 'dimensions' | 'measures' | 'tenantColumn' | 'embeddable' | 'tenantColumnType'>,
  datasetId?: string,
): Promise<EResult<never> | null> {
  const ds = await loadDatasource(db, datasourceId, workspaceId);
  if (!ds) return fail('not_found');
  if (!isDatasetSourceAllowed(ds.type, d.source)) {
    return fail('invalid_query', [
      { path: 'source', message: 'This source is not allowed for the demo datasource' },
    ]);
  }
  const verify = getEngineHooks().verifySource;
  if (verify && ds.status === 'active') {
    const cols = new Set<string>();
    d.dimensions.forEach((x) => cols.add(x.column));
    d.measures.forEach((x) => x.column && cols.add(x.column));
    if (d.tenantColumn) cols.add(d.tenantColumn);
    const r = await verify(ds, d.source, [...cols]);
    if (!r.ok) {
      return fail(
        'validation_failed',
        r.missing.map((m) => ({ path: 'source', message: m === '*' ? 'Table not found' : 'Column not found' })),
      );
    }
  }
  // Strict (fail closed when unverifiable) when a published dashboard already serves this
  // dataset; for a draft dataset an inactive datasource is skipped and publish re-checks.
  let strict = false;
  if (d.embeddable && datasetId !== undefined) {
    const used = await publishedDatasetIds(db, workspaceId);
    strict = used === null || used.has(datasetId);
  }
  const typeIssue = await tenantTypeIssue(ds, d, strict);
  if (typeIssue) return fail('validation_failed', [typeIssue]);
  return null;
}

export async function listDatasets(userId: string, workspaceId: string): Promise<EResult<{ datasets: Dataset[] }>> {
  const db = getDb();
  const access = await requireRole(db, userId, workspaceId, 'viewer');
  if (!access.ok) return access.result;
  const { data, error } = await db
    .from('noesis_datasets')
    .select(DATASET_COLUMNS)
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false });
  if (error) return fail('internal');
  const rows = data ?? [];
  const datasets = rows.map(rowToDataset).filter((d): d is Dataset => d !== null);
  // An unreadable row is a data fault, not an absent dataset: never drop it silently.
  if (datasets.length !== rows.length) {
    console.error(JSON.stringify({ event: 'unparseable_dataset_rows', count: rows.length - datasets.length }));
    return fail('internal');
  }
  return ok({ datasets });
}

async function loadOwned(db: Db, id: string): Promise<Dataset | null | 'error'> {
  const { data, error } = await db.from('noesis_datasets').select(DATASET_COLUMNS).eq('id', id).maybeSingle();
  if (error) return 'error';
  return data ? rowToDataset(data) : null;
}

export async function getDataset(userId: string, id: string): Promise<EResult<Dataset>> {
  const db = getDb();
  const d = await loadOwned(db, id);
  if (d === 'error') return fail('internal');
  if (!d) return fail('not_found');
  const access = await requireRole(db, userId, d.workspaceId, 'viewer');
  if (!access.ok) return access.result;
  return ok(d);
}

export async function createDataset(userId: string, req: CreateDatasetRequest): Promise<EResult<Dataset>> {
  const db = getDb();
  const access = await requireRole(db, userId, req.workspaceId, 'editor');
  if (!access.ok) return access.result;
  const blocked = await checkSource(db, req.workspaceId, req.datasourceId, req);
  if (blocked) return blocked;
  const { data, error } = await db
    .from('noesis_datasets')
    .insert(datasetToRow(req))
    .select(DATASET_COLUMNS)
    .single();
  const created = !error && data ? rowToDataset(data) : null;
  return created ? ok(created, 201) : fail('internal');
}

export async function updateDataset(
  userId: string,
  id: string,
  req: UpdateDatasetRequest,
): Promise<EResult<Dataset>> {
  const db = getDb();
  const current = await loadOwned(db, id);
  if (current === 'error') return fail('internal');
  if (!current) return fail('not_found');
  const access = await requireRole(db, userId, current.workspaceId, 'editor');
  if (!access.ok) return access.result;
  if (current.version !== req.version) return fail('version_conflict');

  const { version: _v, ...patch } = req;
  void _v;
  const defined = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
  const merged = Dataset.safeParse({ ...current, ...defined });
  if (!merged.success) {
    return fail(
      'validation_failed',
      merged.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  const next = merged.data;
  const blocked = await checkSource(db, current.workspaceId, current.datasourceId, next, id);
  if (blocked) return blocked;

  if (req.dimensions !== undefined || req.measures !== undefined) {
    const conflicts = await usageConflicts(db, current.workspaceId, id, next);
    if (conflicts === 'error') return fail('internal');
    if (conflicts.length > 0) return fail('in_use', conflicts);
  }

  const { workspace_id: _w, datasource_id: _d, ...row } = datasetToRow({ ...next, workspaceId: current.workspaceId });
  void _w;
  void _d;
  // Every successful edit advances `version` explicitly (name, embeddable and TTL edits too), so the
  // `.eq('version', n)` guard serialises all writers. The DB trigger noesis_datasets_bump_version
  // computes `old.version + 1` (not `new.version + 1`), so for query-affecting edits it yields the
  // same value: no double bump.
  const { data, error } = await db
    .from('noesis_datasets')
    .update({ ...row, version: current.version + 1, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('workspace_id', current.workspaceId)
    .eq('version', req.version)
    .select(DATASET_COLUMNS)
    .maybeSingle();
  if (error) return fail('internal');
  if (!data) return fail('version_conflict');
  const saved = rowToDataset(data);
  return saved ? ok(saved) : fail('internal');
}

export async function deleteDataset(userId: string, id: string): Promise<EResult<null>> {
  const db = getDb();
  const current = await loadOwned(db, id);
  if (current === 'error') return fail('internal');
  if (!current) return fail('not_found');
  const access = await requireRole(db, userId, current.workspaceId, 'editor');
  if (!access.ok) return access.result;
  const conflicts = await usageConflicts(db, current.workspaceId, id, null);
  if (conflicts === 'error') return fail('internal');
  if (conflicts.length > 0) return fail('in_use', conflicts);
  const { error } = await db
    .from('noesis_datasets')
    .delete()
    .eq('id', id)
    .eq('workspace_id', current.workspaceId);
  if (error) return fail(error.code === '23503' ? 'in_use' : 'internal');
  return ok(null, 204);
}

export async function listDatasetTenants(
  userId: string,
  id: string,
): Promise<EResult<{ values: (string | number)[] }>> {
  const db = getDb();
  const d = await loadOwned(db, id);
  if (d === 'error') return fail('internal');
  if (!d) return fail('not_found');
  const access = await requireRole(db, userId, d.workspaceId, 'editor');
  if (!access.ok) return access.result;
  const limited = await enforceRateLimit(DATASET_TENANTS_LIMIT, userId, d.workspaceId);
  if (limited) return limited;
  try {
    const values = await listTenantValues(createRunDeps(db), {
      workspaceId: d.workspaceId,
      datasetId: id,
    });
    return ok({ values });
  } catch (e) {
    return engineFail(e);
  }
}
