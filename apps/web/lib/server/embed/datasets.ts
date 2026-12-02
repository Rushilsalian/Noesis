import {
  Dataset,
  QuerySpec,
  isDatasetSourceAllowed,
  type CreateDatasetRequest,
  type UpdateDatasetRequest,
} from '@noesis/shared';
import { listTenantValues } from '@noesis/query-engine';
import { getEmbedDb, type EmbedDb } from './db';
import { createRunDeps, getEngineHooks, loadDatasource } from './engine';
import { DATASET_COLUMNS, datasetToRow, rowToDataset } from './mappers';
import { engineFail, fail, ok, requireRole, type Detail, type EResult } from './result';

interface FieldRefs {
  dims: Set<string>;
  measures: Set<string>;
}

function names(d: Pick<Dataset, 'dimensions' | 'measures'>): FieldRefs {
  return {
    dims: new Set(d.dimensions.map((x) => x.name)),
    measures: new Set(d.measures.map((x) => x.name)),
  };
}

/** Fields a stored chart query references that no longer exist in the dataset. */
function missingInSpec(spec: QuerySpec, f: FieldRefs): boolean {
  const all = (n: string): boolean => f.dims.has(n) || f.measures.has(n);
  return (
    spec.dimensions.some((d) => !f.dims.has(d.field)) ||
    spec.measures.some((m) => !f.measures.has(m)) ||
    spec.filters.some((x) => !f.dims.has(x.field)) ||
    spec.sort.some((s) => !all(s.field))
  );
}

/** Charts and dashboard filters that would break if the dataset lost fields. */
async function usageConflicts(
  db: EmbedDb,
  workspaceId: string,
  datasetId: string,
  next: FieldRefs | null,
): Promise<Detail[]> {
  const out: Detail[] = [];
  const charts = await db
    .from('noesis_charts')
    .select('id, query_spec')
    .eq('dataset_id', datasetId)
    .eq('workspace_id', workspaceId);
  for (const c of (charts.data as { id: string; query_spec: unknown }[] | null) ?? []) {
    const spec = QuerySpec.safeParse(c.query_spec);
    if (next === null || !spec.success || missingInSpec(spec.data, next)) {
      out.push({ path: `charts.${c.id}`, message: 'Chart uses a removed field' });
    }
  }
  const dashes = await db
    .from('noesis_dashboards')
    .select('id, filters')
    .eq('workspace_id', workspaceId);
  for (const d of (dashes.data as { id: string; filters: unknown }[] | null) ?? []) {
    const filters = Array.isArray(d.filters) ? (d.filters as unknown[]) : [];
    for (const f of filters) {
      const targets = (f as { targets?: { datasetId?: string; field?: string }[] }).targets ?? [];
      if (targets.some((t) => t.datasetId === datasetId && (next === null || !next.dims.has(t.field ?? '')))) {
        out.push({ path: `dashboards.${d.id}`, message: 'Dashboard filter uses a removed field' });
        break;
      }
    }
  }
  return out;
}

async function checkSource(
  db: EmbedDb,
  workspaceId: string,
  datasourceId: string,
  d: Pick<Dataset, 'source' | 'dimensions' | 'measures' | 'tenantColumn'>,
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
  return null;
}

export async function listDatasets(userId: string, workspaceId: string): Promise<EResult<{ datasets: Dataset[] }>> {
  const db = getEmbedDb();
  const access = await requireRole(db, userId, workspaceId, 'viewer');
  if (!access.ok) return access.result;
  const { data, error } = await db
    .from('noesis_datasets')
    .select(DATASET_COLUMNS)
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false });
  if (error) return fail('internal');
  const datasets = ((data as unknown[] | null) ?? [])
    .map(rowToDataset)
    .filter((d): d is Dataset => d !== null);
  return ok({ datasets });
}

async function loadOwned(db: EmbedDb, id: string): Promise<Dataset | null> {
  const { data } = await db.from('noesis_datasets').select(DATASET_COLUMNS).eq('id', id).maybeSingle();
  return data ? rowToDataset(data) : null;
}

export async function getDataset(userId: string, id: string): Promise<EResult<Dataset>> {
  const db = getEmbedDb();
  const d = await loadOwned(db, id);
  if (!d) return fail('not_found');
  const access = await requireRole(db, userId, d.workspaceId, 'viewer');
  if (!access.ok) return access.result;
  return ok(d);
}

export async function createDataset(userId: string, req: CreateDatasetRequest): Promise<EResult<Dataset>> {
  const db = getEmbedDb();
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
  const db = getEmbedDb();
  const current = await loadOwned(db, id);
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
  const blocked = await checkSource(db, current.workspaceId, current.datasourceId, next);
  if (blocked) return blocked;

  if (req.dimensions !== undefined || req.measures !== undefined) {
    const conflicts = await usageConflicts(db, current.workspaceId, id, names(next));
    if (conflicts.length > 0) return fail('in_use', conflicts);
  }

  const row = datasetToRow({ ...next, workspaceId: current.workspaceId });
  delete row.workspace_id;
  delete row.datasource_id;
  const { data, error } = await db
    .from('noesis_datasets')
    .update({ ...row, updated_at: new Date().toISOString() })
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
  const db = getEmbedDb();
  const current = await loadOwned(db, id);
  if (!current) return fail('not_found');
  const access = await requireRole(db, userId, current.workspaceId, 'editor');
  if (!access.ok) return access.result;
  const conflicts = await usageConflicts(db, current.workspaceId, id, null);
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
  const db = getEmbedDb();
  const d = await loadOwned(db, id);
  if (!d) return fail('not_found');
  const access = await requireRole(db, userId, d.workspaceId, 'editor');
  if (!access.ok) return access.result;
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
