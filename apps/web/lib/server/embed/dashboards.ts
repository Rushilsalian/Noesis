import {
  Dashboard,
  slugify,
  type ChartSpec,
  type CreateChartRequest,
  type CreateDashboardRequest,
  type Dataset,
  type UpdateChartRequest,
  type UpdateDashboardRequest,
  type UpdateLayoutRequest,
} from '@noesis/shared';
import {
  compileQuery,
  dialectOf,
  filterTargetIssues,
  validateQuery,
  type TenantScope,
} from '@noesis/query-engine';
import { getEmbedDb, type EmbedDb } from './db';
import { loadDatasource } from './engine';
import {
  CHART_COLUMNS,
  DASHBOARD_COLUMNS,
  DATASET_COLUMNS,
  chartToRow,
  rowToChart,
  rowToDashboard,
  rowToDashboardListItem,
  rowToDataset,
  type DashboardListItem,
} from './mappers';
import { engineFail, fail, ok, requireRole, type Detail, type EResult } from './result';

export const MAX_CHARTS = 24;

async function loadDashboardRow(db: EmbedDb, id: string): Promise<Record<string, unknown> | null> {
  const { data } = await db.from('noesis_dashboards').select(DASHBOARD_COLUMNS).eq('id', id).maybeSingle();
  return (data as Record<string, unknown> | null) ?? null;
}

async function loadCharts(db: EmbedDb, dashboardId: string, workspaceId: string): Promise<ChartSpec[]> {
  const { data } = await db
    .from('noesis_charts')
    .select(CHART_COLUMNS)
    .eq('dashboard_id', dashboardId)
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: true });
  return ((data as unknown[] | null) ?? []).map(rowToChart).filter((c): c is ChartSpec => c !== null);
}

async function loadDashboard(db: EmbedDb, id: string): Promise<Dashboard | null> {
  const row = await loadDashboardRow(db, id);
  if (!row) return null;
  const charts = await loadCharts(db, id, String(row.workspace_id));
  return rowToDashboard(row, charts);
}

async function loadDataset(db: EmbedDb, id: string, workspaceId: string): Promise<Dataset | null> {
  const { data } = await db
    .from('noesis_datasets')
    .select(DATASET_COLUMNS)
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .maybeSingle();
  return data ? rowToDataset(data) : null;
}

/** Best-effort version bump after chart changes (no body version on chart routes). */
async function bumpVersion(db: EmbedDb, d: Dashboard): Promise<void> {
  await db
    .from('noesis_dashboards')
    .update({ version: d.version + 1, updated_at: new Date().toISOString() })
    .eq('id', d.id)
    .eq('workspace_id', d.workspaceId)
    .eq('version', d.version);
}

async function datasetsFor(db: EmbedDb, workspaceId: string, ids: string[]): Promise<Map<string, Dataset>> {
  const out = new Map<string, Dataset>();
  for (const id of new Set(ids)) {
    const d = await loadDataset(db, id, workspaceId);
    if (d) out.set(id, d);
  }
  return out;
}

export async function listDashboards(
  userId: string,
  workspaceId: string,
): Promise<EResult<{ dashboards: DashboardListItem[] }>> {
  const db = getEmbedDb();
  const access = await requireRole(db, userId, workspaceId, 'viewer');
  if (!access.ok) return access.result;
  const { data, error } = await db
    .from('noesis_dashboards')
    .select(DASHBOARD_COLUMNS)
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false });
  if (error) return fail('internal');
  const dashboards = ((data as unknown[] | null) ?? [])
    .map(rowToDashboardListItem)
    .filter((d): d is DashboardListItem => d !== null);
  return ok({ dashboards });
}

export async function getDashboard(userId: string, id: string): Promise<EResult<Dashboard>> {
  const db = getEmbedDb();
  const row = await loadDashboardRow(db, id);
  if (!row) return fail('not_found');
  const access = await requireRole(db, userId, String(row.workspace_id), 'viewer');
  if (!access.ok) return access.result;
  const d = await loadDashboard(db, id);
  return d ? ok(d) : fail('internal');
}

export async function createDashboard(
  userId: string,
  req: CreateDashboardRequest,
): Promise<EResult<Dashboard>> {
  const db = getEmbedDb();
  const access = await requireRole(db, userId, req.workspaceId, 'editor');
  if (!access.ok) return access.result;
  const slug = req.slug ?? slugify(req.name);
  if (slug === '') {
    return fail('validation_failed', [{ path: 'slug', message: 'Provide a slug' }]);
  }
  const { data, error } = await db
    .from('noesis_dashboards')
    .insert({ workspace_id: req.workspaceId, name: req.name, slug, created_by: userId })
    .select(DASHBOARD_COLUMNS)
    .single();
  if (error?.code === '23505') return fail('slug_taken');
  if (error || !data) return fail('internal');
  const d = rowToDashboard(data, []);
  return d ? ok(d, 201) : fail('internal');
}

export async function updateDashboard(
  userId: string,
  id: string,
  req: UpdateDashboardRequest,
): Promise<EResult<Dashboard>> {
  const db = getEmbedDb();
  const cur = await loadDashboard(db, id);
  if (!cur) return fail('not_found');
  const access = await requireRole(db, userId, cur.workspaceId, 'editor');
  if (!access.ok) return access.result;
  if (cur.version !== req.version) return fail('version_conflict');

  if (req.filters) {
    const ds = await datasetsFor(db, cur.workspaceId, req.filters.flatMap((f) => f.targets.map((t) => t.datasetId)));
    const issues = filterTargetIssues(req.filters, ds);
    if (issues.length > 0) return fail('validation_failed', issues);
  }
  const patch: Record<string, unknown> = {
    version: cur.version + 1,
    updated_at: new Date().toISOString(),
  };
  if (req.name !== undefined) patch.name = req.name;
  if (req.filters !== undefined) patch.filters = req.filters;
  const { data, error } = await db
    .from('noesis_dashboards')
    .update(patch)
    .eq('id', id)
    .eq('workspace_id', cur.workspaceId)
    .eq('version', req.version)
    .select(DASHBOARD_COLUMNS)
    .maybeSingle();
  if (error) return fail('internal');
  if (!data) return fail('version_conflict');
  const d = rowToDashboard(data, cur.charts);
  return d ? ok(d) : fail('internal');
}

export async function deleteDashboard(userId: string, id: string): Promise<EResult<null>> {
  const db = getEmbedDb();
  const row = await loadDashboardRow(db, id);
  if (!row) return fail('not_found');
  const workspaceId = String(row.workspace_id);
  const access = await requireRole(db, userId, workspaceId, 'editor');
  if (!access.ok) return access.result;
  const { error } = await db.from('noesis_dashboards').delete().eq('id', id).eq('workspace_id', workspaceId);
  return error ? fail('internal') : ok(null, 204);
}

type ChartInput = CreateChartRequest | UpdateChartRequest;

async function validateChart(
  db: EmbedDb,
  workspaceId: string,
  req: ChartInput,
): Promise<EResult<never> | null> {
  const dataset = await loadDataset(db, req.datasetId, workspaceId);
  if (!dataset) return fail('validation_failed', [{ path: 'datasetId', message: 'Unknown dataset' }]);
  try {
    validateQuery(req.query, dataset);
  } catch (e) {
    return engineFail(e);
  }
  return null;
}

export async function addChart(
  userId: string,
  dashboardId: string,
  req: CreateChartRequest,
): Promise<EResult<ChartSpec>> {
  const db = getEmbedDb();
  const cur = await loadDashboard(db, dashboardId);
  if (!cur) return fail('not_found');
  const access = await requireRole(db, userId, cur.workspaceId, 'editor');
  if (!access.ok) return access.result;
  if (cur.charts.length >= MAX_CHARTS) {
    return fail('validation_failed', [{ path: 'charts', message: `At most ${MAX_CHARTS} charts` }]);
  }
  const bad = await validateChart(db, cur.workspaceId, req);
  if (bad) return bad;
  const { data, error } = await db
    .from('noesis_charts')
    .insert(chartToRow(cur.workspaceId, dashboardId, req))
    .select(CHART_COLUMNS)
    .single();
  const chart = !error && data ? rowToChart(data) : null;
  if (!chart) return fail('internal');
  await bumpVersion(db, cur);
  return ok(chart, 201);
}

export async function updateChart(
  userId: string,
  dashboardId: string,
  chartId: string,
  req: UpdateChartRequest,
): Promise<EResult<ChartSpec>> {
  const db = getEmbedDb();
  const cur = await loadDashboard(db, dashboardId);
  if (!cur || !cur.charts.some((c) => c.id === chartId)) return fail('not_found');
  const access = await requireRole(db, userId, cur.workspaceId, 'editor');
  if (!access.ok) return access.result;
  const bad = await validateChart(db, cur.workspaceId, req);
  if (bad) return bad;
  const row = chartToRow(cur.workspaceId, dashboardId, req);
  delete row.workspace_id;
  delete row.dashboard_id;
  const { data, error } = await db
    .from('noesis_charts')
    .update({ ...row, updated_at: new Date().toISOString() })
    .eq('id', chartId)
    .eq('dashboard_id', dashboardId)
    .eq('workspace_id', cur.workspaceId)
    .select(CHART_COLUMNS)
    .maybeSingle();
  const chart = !error && data ? rowToChart(data) : null;
  if (!chart) return fail(error ? 'internal' : 'not_found');
  await bumpVersion(db, cur);
  return ok(chart);
}

export async function deleteChart(userId: string, dashboardId: string, chartId: string): Promise<EResult<null>> {
  const db = getEmbedDb();
  const cur = await loadDashboard(db, dashboardId);
  if (!cur || !cur.charts.some((c) => c.id === chartId)) return fail('not_found');
  const access = await requireRole(db, userId, cur.workspaceId, 'editor');
  if (!access.ok) return access.result;
  const { error } = await db
    .from('noesis_charts')
    .delete()
    .eq('id', chartId)
    .eq('dashboard_id', dashboardId)
    .eq('workspace_id', cur.workspaceId);
  if (error) return fail('internal');
  await bumpVersion(db, cur);
  return ok(null, 204);
}

export async function updateLayout(
  userId: string,
  dashboardId: string,
  req: UpdateLayoutRequest,
): Promise<EResult<{ updated: number }>> {
  const db = getEmbedDb();
  const cur = await loadDashboard(db, dashboardId);
  if (!cur) return fail('not_found');
  const access = await requireRole(db, userId, cur.workspaceId, 'editor');
  if (!access.ok) return access.result;
  const known = new Set(cur.charts.map((c) => c.id));
  const bad = req.items.filter((i) => !known.has(i.id));
  if (bad.length > 0) {
    return fail('validation_failed', bad.map((b) => ({ path: `items.${b.id}`, message: 'Unknown chart' })));
  }
  for (const item of req.items) {
    const { error } = await db
      .from('noesis_charts')
      .update({ position: item.position, updated_at: new Date().toISOString() })
      .eq('id', item.id)
      .eq('dashboard_id', dashboardId)
      .eq('workspace_id', cur.workspaceId);
    if (error) return fail('internal');
  }
  await bumpVersion(db, cur);
  return ok({ updated: req.items.length });
}

const ZERO_UUID = '00000000-0000-4000-8000-000000000000';

function probeScope(d: Dataset): TenantScope {
  if (d.tenantColumnType === 'integer') return { kind: 'tenant', value: 1 };
  if (d.tenantColumnType === 'uuid') return { kind: 'tenant', value: ZERO_UUID };
  return { kind: 'tenant', value: 'probe' };
}

/** Reasons the dashboard cannot be published (empty = ok). */
export async function publishBlockers(db: EmbedDb, d: Dashboard): Promise<Detail[]> {
  const out: Detail[] = [];
  if (d.charts.length === 0) out.push({ path: 'charts', message: 'Add at least one chart' });
  const datasets = await datasetsFor(db, d.workspaceId, d.charts.map((c) => c.datasetId));
  out.push(...filterTargetIssues(d.filters, datasets));
  const dialects = new Map<string, ReturnType<typeof dialectOf> | null>();
  for (const c of d.charts) {
    const ds = datasets.get(c.datasetId);
    const path = `charts.${c.id}`;
    if (!ds) {
      out.push({ path, message: 'Dataset not found' });
      continue;
    }
    if (!ds.embeddable) out.push({ path, message: 'Dataset is not embeddable' });
    if (!dialects.has(ds.datasourceId)) {
      const src = await loadDatasource(db, ds.datasourceId, d.workspaceId);
      dialects.set(ds.datasourceId, src ? dialectOf(src.type) : null);
    }
    const dialect = dialects.get(ds.datasourceId);
    if (!dialect) {
      out.push({ path, message: 'Datasource not found' });
      continue;
    }
    if (ds.embeddable) {
      try {
        compileQuery({ spec: c.query, dataset: ds, dialect, scope: probeScope(ds) });
      } catch {
        out.push({ path, message: 'Chart query does not compile' });
      }
    }
  }
  return out;
}

export async function publishDashboard(userId: string, id: string): Promise<EResult<Dashboard>> {
  const db = getEmbedDb();
  const cur = await loadDashboard(db, id);
  if (!cur) return fail('not_found');
  const access = await requireRole(db, userId, cur.workspaceId, 'editor');
  if (!access.ok) return access.result;
  const blockers = await publishBlockers(db, cur);
  if (blockers.length > 0) return fail('publish_blocked', blockers);
  const publishedAt = new Date().toISOString();
  const frozen: Dashboard = { ...cur, status: 'published', publishedAt };
  const { data, error } = await db
    .from('noesis_dashboards')
    .update({
      status: 'published',
      published_at: publishedAt,
      published_spec: frozen,
      published_version: cur.version,
      updated_at: publishedAt,
    })
    .eq('id', id)
    .eq('workspace_id', cur.workspaceId)
    .select(DASHBOARD_COLUMNS)
    .maybeSingle();
  if (error || !data) return fail('internal');
  await db.from('noesis_audit_log').insert({
    workspace_id: cur.workspaceId,
    actor_id: userId,
    action: 'dashboard.publish',
    target_type: 'dashboard',
    target_id: id,
    metadata: { version: cur.version, charts: cur.charts.length },
  });
  const d = rowToDashboard(data, cur.charts);
  return d ? ok(d) : fail('internal');
}

export async function unpublishDashboard(userId: string, id: string): Promise<EResult<Dashboard>> {
  const db = getEmbedDb();
  const cur = await loadDashboard(db, id);
  if (!cur) return fail('not_found');
  const access = await requireRole(db, userId, cur.workspaceId, 'editor');
  if (!access.ok) return access.result;
  const { data, error } = await db
    .from('noesis_dashboards')
    .update({
      status: 'draft',
      published_at: null,
      published_spec: null,
      published_version: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('workspace_id', cur.workspaceId)
    .select(DASHBOARD_COLUMNS)
    .maybeSingle();
  if (error || !data) return fail('internal');
  await db.from('noesis_audit_log').insert({
    workspace_id: cur.workspaceId,
    actor_id: userId,
    action: 'dashboard.unpublish',
    target_type: 'dashboard',
    target_id: id,
    metadata: {},
  });
  const d = rowToDashboard(data, cur.charts);
  return d ? ok(d) : fail('internal');
}
