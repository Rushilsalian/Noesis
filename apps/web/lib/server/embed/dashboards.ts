import {
  Dashboard,
  MAX_CHARTS,
  slugify,
  type ChartSpec,
  type CreateChartRequest,
  type CreateDashboardRequest,
  type Dataset,
  type UpdateChartRequest,
  type UpdateDashboardRequest,
  type MemberRole,
  type UpdateLayoutRequest,
} from '@noesis/shared';
import {
  compileQuery,
  dialectOf,
  filterTargetIssues,
  validateQuery,
  type TenantScope,
} from '@noesis/query-engine';
import { checkDashboardLimit } from '../billing/limits';
import type { Json } from '@noesis/db/types';
import { getDb, type Db } from '../db';
import { loadDatasource } from './engine';
import { tenantTypeIssue } from './tenant-type';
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

type JsonValue = NonNullable<Json>;

type Loaded = { ok: true; d: Dashboard } | { ok: false; result: EResult<never> };

/** Chart rows for a dashboard; null on a DB error or when any row cannot be parsed (never dropped). */
async function loadCharts(db: Db, dashboardId: string, workspaceId: string): Promise<ChartSpec[] | null> {
  const { data, error } = await db
    .from('noesis_charts')
    .select(CHART_COLUMNS)
    .eq('dashboard_id', dashboardId)
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: true });
  if (error) return null;
  const rows = data ?? [];
  const charts = rows.map(rowToChart).filter((c): c is ChartSpec => c !== null);
  if (charts.length !== rows.length) {
    console.error(JSON.stringify({ event: 'unparseable_chart_rows', count: rows.length - charts.length }));
    return null;
  }
  return charts;
}

/**
 * Loads a dashboard for a signed-in member. Membership is checked BEFORE the charts are read or
 * parsed, so a non-member gets the same 404 whether the dashboard exists, is unreadable or is
 * absent (no existence oracle through a 500). Callers must not re-check access.
 */
export async function loadDashboard(db: Db, id: string, userId: string, min: MemberRole): Promise<Loaded> {
  const { data, error } = await db.from('noesis_dashboards').select(DASHBOARD_COLUMNS).eq('id', id).maybeSingle();
  if (error) return { ok: false, result: fail('internal') };
  if (!data) return { ok: false, result: fail('not_found') };
  const access = await requireRole(db, userId, data.workspace_id, min);
  if (!access.ok) return { ok: false, result: access.result };
  const charts = await loadCharts(db, id, data.workspace_id);
  if (!charts) return { ok: false, result: fail('internal') };
  const d = rowToDashboard(data, charts);
  return d ? { ok: true, d } : { ok: false, result: fail('internal') };
}

async function loadDataset(db: Db, id: string, workspaceId: string): Promise<Dataset | null> {
  const { data } = await db
    .from('noesis_datasets')
    .select(DATASET_COLUMNS)
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .maybeSingle();
  return data ? rowToDataset(data) : null;
}

/** Datasets of this workspace by id, in one query. */
async function datasetsFor(db: Db, workspaceId: string, ids: string[]): Promise<Map<string, Dataset>> {
  const out = new Map<string, Dataset>();
  const unique = [...new Set(ids)];
  if (unique.length === 0) return out;
  const { data } = await db
    .from('noesis_datasets')
    .select(DATASET_COLUMNS)
    .eq('workspace_id', workspaceId)
    .in('id', unique);
  for (const row of data ?? []) {
    const d = rowToDataset(row);
    if (d) out.set(d.id, d);
  }
  return out;
}

const BUMP_ATTEMPTS = 4;

/**
 * Advances the dashboard version after a chart change that carries no client version. The chart
 * write already happened and commutes with other edits, so a lost race re-reads the current
 * version and bumps again. Returns the new version, or null if the bump could not be made.
 */
async function bumpVersion(db: Db, workspaceId: string, id: string, from: number): Promise<number | null> {
  let v = from;
  for (let i = 0; i < BUMP_ATTEMPTS; i += 1) {
    const { data, error } = await db
      .from('noesis_dashboards')
      .update({ version: v + 1, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('workspace_id', workspaceId)
      .eq('version', v)
      .select('version')
      .maybeSingle();
    if (error) return null;
    if (data) return data.version;
    const cur = await db
      .from('noesis_dashboards')
      .select('version')
      .eq('id', id)
      .eq('workspace_id', workspaceId)
      .maybeSingle();
    if (cur.error || !cur.data) return null;
    v = cur.data.version;
  }
  return null;
}

export async function listDashboards(
  userId: string,
  workspaceId: string,
): Promise<EResult<{ dashboards: DashboardListItem[] }>> {
  const db = getDb();
  const access = await requireRole(db, userId, workspaceId, 'viewer');
  if (!access.ok) return access.result;
  const { data, error } = await db
    .from('noesis_dashboards')
    .select(DASHBOARD_COLUMNS)
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false });
  if (error) return fail('internal');
  const rows = data ?? [];
  const dashboards = rows.map(rowToDashboardListItem).filter((d): d is DashboardListItem => d !== null);
  if (dashboards.length !== rows.length) {
    console.error(JSON.stringify({ event: 'unparseable_dashboard_rows', count: rows.length - dashboards.length }));
    return fail('internal');
  }
  return ok({ dashboards });
}

export async function getDashboard(userId: string, id: string): Promise<EResult<Dashboard>> {
  const db = getDb();
  const cur = await loadDashboard(db, id, userId, 'viewer');
  if (!cur.ok) return cur.result;
  return ok(cur.d);
}

export async function createDashboard(
  userId: string,
  req: CreateDashboardRequest,
): Promise<EResult<Dashboard>> {
  const db = getDb();
  const access = await requireRole(db, userId, req.workspaceId, 'editor');
  if (!access.ok) return access.result;
  const slug = req.slug ?? slugify(req.name);
  if (slug === '') {
    return fail('validation_failed', [{ path: 'slug', message: 'Provide a slug' }]);
  }
  const limit = await checkDashboardLimit(db, req.workspaceId);
  if (!limit.allowed) {
    return fail('plan_limit_exceeded', [
      {
        path: 'plan',
        message: `${limit.plan.name} plan allows up to ${limit.plan.maxDashboards} dashboards.`,
      },
    ]);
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
  const db = getDb();
  const loaded = await loadDashboard(db, id, userId, 'editor');
  if (!loaded.ok) return loaded.result;
  const cur = loaded.d;
  if (cur.version !== req.version) return fail('version_conflict');

  if (req.filters) {
    const ds = await datasetsFor(db, cur.workspaceId, req.filters.flatMap((f) => f.targets.map((t) => t.datasetId)));
    const issues = filterTargetIssues(req.filters, ds);
    if (issues.length > 0) return fail('validation_failed', issues);
  }
  const patch = {
    version: cur.version + 1,
    updated_at: new Date().toISOString(),
    ...(req.name !== undefined ? { name: req.name } : {}),
    ...(req.filters !== undefined ? { filters: req.filters as unknown as JsonValue } : {}),
  };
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
  const db = getDb();
  const { data, error: readError } = await db.from('noesis_dashboards').select('workspace_id').eq('id', id).maybeSingle();
  if (readError) return fail('internal');
  if (!data) return fail('not_found');
  const access = await requireRole(db, userId, data.workspace_id, 'editor');
  if (!access.ok) return access.result;
  const { error } = await db.from('noesis_dashboards').delete().eq('id', id).eq('workspace_id', data.workspace_id);
  return error ? fail('internal') : ok(null, 204);
}

type ChartInput = CreateChartRequest | UpdateChartRequest;

async function validateChart(
  db: Db,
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
): Promise<EResult<ChartSpec & { version: number }>> {
  const db = getDb();
  const loaded = await loadDashboard(db, dashboardId, userId, 'editor');
  if (!loaded.ok) return loaded.result;
  const cur = loaded.d;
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
  const version = await bumpVersion(db, cur.workspaceId, dashboardId, cur.version);
  if (version === null) return fail('internal');
  return ok({ ...chart, version }, 201);
}

export async function updateChart(
  userId: string,
  dashboardId: string,
  chartId: string,
  req: UpdateChartRequest,
): Promise<EResult<ChartSpec & { version: number }>> {
  const db = getDb();
  const loaded = await loadDashboard(db, dashboardId, userId, 'editor');
  if (!loaded.ok) return loaded.result;
  const cur = loaded.d;
  if (!cur.charts.some((c) => c.id === chartId)) return fail('not_found');
  const bad = await validateChart(db, cur.workspaceId, req);
  if (bad) return bad;
  const { workspace_id: _w, dashboard_id: _d, ...row } = chartToRow(cur.workspaceId, dashboardId, req);
  void _w;
  void _d;
  const { data, error } = await db
    .from('noesis_charts')
    .update({ ...row, updated_at: new Date().toISOString() })
    .eq('id', chartId)
    .eq('dashboard_id', dashboardId)
    .eq('workspace_id', cur.workspaceId)
    .select(CHART_COLUMNS)
    .maybeSingle();
  const chart = !error && data ? rowToChart(data) : null;
  if (!chart) return fail(error || data ? 'internal' : 'not_found');
  const version = await bumpVersion(db, cur.workspaceId, dashboardId, cur.version);
  if (version === null) return fail('internal');
  return ok({ ...chart, version });
}

export async function deleteChart(
  userId: string,
  dashboardId: string,
  chartId: string,
): Promise<EResult<{ version: number }>> {
  const db = getDb();
  const loaded = await loadDashboard(db, dashboardId, userId, 'editor');
  if (!loaded.ok) return loaded.result;
  const cur = loaded.d;
  if (!cur.charts.some((c) => c.id === chartId)) return fail('not_found');
  const { error } = await db
    .from('noesis_charts')
    .delete()
    .eq('id', chartId)
    .eq('dashboard_id', dashboardId)
    .eq('workspace_id', cur.workspaceId);
  if (error) return fail('internal');
  const version = await bumpVersion(db, cur.workspaceId, dashboardId, cur.version);
  if (version === null) return fail('internal');
  return ok({ version });
}

/**
 * Layout save. The dashboard version is advanced first, guarded on the version the caller saw
 * (the optional `req.version`, else the version just read), so a lost race is a 409 before any
 * position is written. Positions are then written as position-only UPDATEs scoped to this
 * dashboard and workspace: they cannot overwrite a concurrent chart edit and cannot re-insert a
 * chart deleted meanwhile. Positions are independent, so a partial failure is harmless (the
 * version is already bumped and the client reloads on error). The optional `req.version` guard
 * is not sent by the console today: position-only writes commute, so it is not required.
 */
export async function updateLayout(
  userId: string,
  dashboardId: string,
  req: UpdateLayoutRequest,
): Promise<EResult<{ updated: number; version: number }>> {
  const db = getDb();
  const loaded = await loadDashboard(db, dashboardId, userId, 'editor');
  if (!loaded.ok) return loaded.result;
  const cur = loaded.d;
  if (req.version !== undefined && req.version !== cur.version) return fail('version_conflict');
  const byId = new Map(cur.charts.map((c) => [c.id, c]));
  const bad = req.items.filter((i) => !byId.has(i.id));
  if (bad.length > 0) {
    return fail('validation_failed', bad.map((b) => ({ path: `items.${b.id}`, message: 'Unknown chart' })));
  }

  const { data: bumped, error: bumpError } = await db
    .from('noesis_dashboards')
    .update({ version: cur.version + 1, updated_at: new Date().toISOString() })
    .eq('id', dashboardId)
    .eq('workspace_id', cur.workspaceId)
    .eq('version', cur.version)
    .select('version')
    .maybeSingle();
  if (bumpError) return fail('internal');
  if (!bumped) return fail('version_conflict');

  if (req.items.length > 0) {
    const now = new Date().toISOString();
    const results = await Promise.all(
      req.items.map((item) =>
        db
          .from('noesis_charts')
          .update({ position: item.position as unknown as JsonValue, updated_at: now })
          .eq('id', item.id)
          .eq('dashboard_id', dashboardId)
          .eq('workspace_id', cur.workspaceId),
      ),
    );
    if (results.some((r) => r.error)) return fail('internal');
  }
  return ok({ updated: req.items.length, version: bumped.version });
}

const ZERO_UUID = '00000000-0000-4000-8000-000000000000';

function probeScope(d: Dataset): TenantScope {
  if (d.tenantColumnType === 'integer') return { kind: 'tenant', value: 1 };
  if (d.tenantColumnType === 'uuid') return { kind: 'tenant', value: ZERO_UUID };
  return { kind: 'tenant', value: 'probe' };
}

/** Reasons the dashboard cannot be published (empty = ok). */
export async function publishBlockers(db: Db, d: Dashboard): Promise<Detail[]> {
  const out: Detail[] = [];
  if (d.charts.length === 0) out.push({ path: 'charts', message: 'Add at least one chart' });
  const datasets = await datasetsFor(db, d.workspaceId, d.charts.map((c) => c.datasetId));
  out.push(...filterTargetIssues(d.filters, datasets));
  const dialects = new Map<string, ReturnType<typeof dialectOf> | null>();
  const typeChecked = new Set<string>();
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
    // Declared tenant column type must match the real column (MySQL '12abc' = 12 coercion).
    if (ds.embeddable && !typeChecked.has(ds.id)) {
      typeChecked.add(ds.id);
      const src = await loadDatasource(db, ds.datasourceId, d.workspaceId);
      const issue = src ? await tenantTypeIssue(src, ds, true) : null;
      if (issue) out.push({ path: `datasets.${ds.id}.${issue.path}`, message: issue.message });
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
  const db = getDb();
  const loaded = await loadDashboard(db, id, userId, 'editor');
  if (!loaded.ok) return loaded.result;
  const cur = loaded.d;
  const blockers = await publishBlockers(db, cur);
  if (blockers.length > 0) return fail('publish_blocked', blockers);
  const publishedAt = new Date().toISOString();
  const frozen: Dashboard = { ...cur, status: 'published', publishedAt };
  // Guarded on the version that was validated and frozen: an edit that landed meanwhile is a 409,
  // never a publish of content that was not checked.
  const { data, error } = await db
    .from('noesis_dashboards')
    .update({
      status: 'published',
      published_at: publishedAt,
      published_spec: frozen as unknown as Json,
      published_version: cur.version,
      version: cur.version + 1,
      updated_at: publishedAt,
    })
    .eq('id', id)
    .eq('workspace_id', cur.workspaceId)
    .eq('version', cur.version)
    .select(DASHBOARD_COLUMNS)
    .maybeSingle();
  if (error) return fail('internal');
  if (!data) return fail('version_conflict');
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
  const db = getDb();
  const loaded = await loadDashboard(db, id, userId, 'editor');
  if (!loaded.ok) return loaded.result;
  const cur = loaded.d;
  const { data, error } = await db
    .from('noesis_dashboards')
    .update({
      status: 'draft',
      published_at: null,
      published_spec: null,
      published_version: null,
      version: cur.version + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('workspace_id', cur.workspaceId)
    .eq('version', cur.version)
    .select(DASHBOARD_COLUMNS)
    .maybeSingle();
  if (error) return fail('internal');
  if (!data) return fail('version_conflict');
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
