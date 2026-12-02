import {
  DashboardFilter,
  QuerySpec,
  type ChartQueryRequest,
  type PreviewQueryRequest,
  type QueryResult,
} from '@noesis/shared';
import { createConsoleScope, runQuery } from '@noesis/query-engine';
import { z } from 'zod';
import { getDb } from '../db';
import { createRunDeps } from './engine';
import { QUERY_CHART_LIMIT, QUERY_PREVIEW_LIMIT, enforceRateLimit } from '../datasources/rate-limit';
import { engineFail, fail, ok, requireRole, type EResult } from './result';

/** Ad-hoc console preview. Editor only. Dashboard filter values need a dashboard: not accepted here. */
export async function previewQuery(
  userId: string,
  req: PreviewQueryRequest,
  requestId: string,
): Promise<EResult<QueryResult>> {
  const db = getDb();
  const access = await requireRole(db, userId, req.workspaceId, 'editor');
  if (!access.ok) return access.result;
  const limited = await enforceRateLimit(QUERY_PREVIEW_LIMIT, userId, req.workspaceId);
  if (limited) return limited;
  if (req.filterValues && Object.keys(req.filterValues).length > 0) {
    return fail('validation_failed', [
      { path: 'filterValues', message: 'Filter values apply to saved charts only' },
    ]);
  }
  try {
    const result = await runQuery(createRunDeps(db), {
      workspaceId: req.workspaceId,
      spec: req.query,
      cache: req.cache,
      requestId,
      source: 'console',
      scope: createConsoleScope(access.role, req.previewTenant),
    });
    return ok(result);
  } catch (e) {
    return engineFail(e);
  }
}

/** Saved chart only; viewers may run it. Declared dashboard filters are merged server-side. */
export async function chartQuery(
  userId: string,
  req: ChartQueryRequest,
  requestId: string,
): Promise<EResult<QueryResult>> {
  const db = getDb();
  const { data: c, error: chartError } = await db
    .from('noesis_charts')
    .select('id, dashboard_id, workspace_id, query_spec')
    .eq('id', req.chartId)
    .maybeSingle();
  if (chartError) return fail('internal');
  if (!c) return fail('not_found');
  const access = await requireRole(db, userId, c.workspace_id, 'viewer');
  if (!access.ok) return access.result;
  const limited = await enforceRateLimit(QUERY_CHART_LIMIT, userId, c.workspace_id);
  if (limited) return limited;

  const spec = QuerySpec.safeParse(c.query_spec);
  if (!spec.success) return fail('internal');
  const { data: dash, error: dashError } = await db
    .from('noesis_dashboards')
    .select('filters')
    .eq('id', c.dashboard_id)
    .eq('workspace_id', c.workspace_id)
    .maybeSingle();
  if (dashError) return fail('internal');
  if (!dash) return fail('not_found');
  const filters = z.array(DashboardFilter).safeParse(dash.filters);
  if (!filters.success) return fail('internal');

  try {
    const result = await runQuery(createRunDeps(db), {
      workspaceId: c.workspace_id,
      spec: spec.data,
      filterValues: req.filterValues,
      dashboardFilters: filters.data,
      dashboardId: c.dashboard_id,
      chartId: c.id,
      cache: req.cache,
      requestId,
      source: 'console',
      scope: createConsoleScope(access.role, req.previewTenant),
    });
    return ok(result);
  } catch (e) {
    return engineFail(e);
  }
}
