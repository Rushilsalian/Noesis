import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { cleanupUsers, svc } from './helpers';

/** Shared fixtures for the Embed e2e files. Counts and ids only; no secrets are read or printed. */

export async function mkWorkspace(slug: string, name: string, owner: string): Promise<string> {
  const res = await svc.rpc('noesis_create_workspace', { p_name: name, p_slug: slug, p_owner: owner });
  if (res.error) throw new Error(`create workspace failed: ${res.error.message}`);
  return (res.data as { id: string }).id;
}

export async function addMember(
  workspaceId: string,
  userId: string,
  role: 'admin' | 'editor' | 'viewer',
): Promise<void> {
  const { error } = await svc.from('noesis_workspace_members').insert({ workspace_id: workspaceId, user_id: userId, role });
  if (error) throw new Error(`add member failed: ${error.message}`);
}

/**
 * Deletes every Embed row of the given workspaces in FK-safe order (charts and datasets are
 * ON DELETE RESTRICT parents, so a plain workspace cascade is not reliable), then the users.
 */
export async function cleanupEmbed(workspaceIds: string[], userIds: string[]): Promise<void> {
  if (workspaceIds.length > 0) {
    await svc.from('noesis_query_cache').delete().in('workspace_id', workspaceIds);
    await svc.from('noesis_query_log').delete().in('workspace_id', workspaceIds);
    await svc.from('noesis_dashboards').delete().in('workspace_id', workspaceIds);
    await svc.from('noesis_charts').delete().in('workspace_id', workspaceIds);
    await svc.from('noesis_datasets').delete().in('workspace_id', workspaceIds);
    await svc.from('noesis_datasources').delete().in('workspace_id', workspaceIds);
    await svc.from('noesis_workspaces').delete().in('id', workspaceIds);
  }
  await cleanupUsers(userIds);
}

/** Counts rows left in these workspaces (used to assert cleanup in tests). */
export async function leftoverCount(workspaceIds: string[]): Promise<number> {
  let n = 0;
  for (const t of ['noesis_datasources', 'noesis_datasets', 'noesis_dashboards', 'noesis_charts']) {
    const r = await svc.from(t).select('*', { count: 'exact', head: true }).in('workspace_id', workspaceIds);
    n += r.count ?? 0;
  }
  return n;
}

export const originOf = (baseURL: string | undefined): string => new URL(baseURL ?? 'http://localhost:3000').origin;

type Json = Record<string, unknown>;

/** Accepts both `{ key: {...} }` envelopes and bare bodies. */
export function unwrap<T = Json>(body: unknown, key: string): T {
  const b = body as Json;
  return (b && typeof b === 'object' && key in b ? b[key] : b) as T;
}

export async function apiPost(
  req: APIRequestContext,
  origin: string,
  path: string,
  data: unknown,
): Promise<{ status: number; body: unknown }> {
  const res = await req.post(path, { headers: { origin }, data });
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status(), body };
}

/** True when the chart body shows real content: no loading/empty/error placeholder and the type's view is present. */
export async function cardRendered(card: Locator): Promise<boolean> {
  const body = card.getByTestId('chart-body');
  if ((await body.locator('[data-state]').count()) > 0) return false;
  const type = await card.getAttribute('data-chart-type');
  if (type === 'kpi') return (await body.locator('[role="group"]').count()) > 0;
  if (type === 'table') return (await body.locator('tbody tr').count()) > 0;
  return (await body.locator('[role="img"] canvas').count()) > 0;
}

/** Why a card is not rendered, for assertion messages (placeholder kind and text, never data). */
export async function cardState(card: Locator): Promise<string> {
  const st = card.getByTestId('chart-body').locator('[data-state]').first();
  if ((await st.count()) === 0) return 'no-placeholder';
  return `${await st.getAttribute('data-state')}: ${(await st.innerText()).slice(0, 120)}`;
}

export const DEMO_ORDERS ={ schema: 'public', table: 'noesis_demo_orders' } as const;

const fmt = { style: 'number', notation: 'indian', compact: false, decimals: 2 } as const;

export function demoDatasetBody(workspaceId: string, datasourceId: string, name: string, cacheTtlSeconds = 600): Json {
  return {
    workspaceId,
    datasourceId,
    name,
    source: DEMO_ORDERS,
    dimensions: [
      { name: 'region', label: 'Region', column: 'region', type: 'string' },
      { name: 'category', label: 'Category', column: 'category', type: 'string' },
      { name: 'order_date', label: 'Order date', column: 'order_date', type: 'date' },
    ],
    measures: [
      { name: 'row_count', label: 'Orders', agg: 'count', column: null, format: fmt },
      { name: 'amount_inr', label: 'Revenue', agg: 'sum', column: 'amount_inr', format: { ...fmt, style: 'currency', currency: 'INR' } },
    ],
    tenantColumn: 'tenant_id',
    tenantColumnType: 'string',
    embeddable: true,
    cacheTtlSeconds,
  };
}

export interface SeededDashboard {
  datasourceId: string;
  datasetId: string;
  dashboardId: string;
  chartTitles: string[];
}

/** Seeds datasource -> test -> dataset -> dashboard with 6 charts through the v1 API as the signed-in page user. */
export async function seedDemoDashboard(
  page: Page,
  workspaceId: string,
  baseURL: string | undefined,
  label: string,
  cacheTtlSeconds = 600,
): Promise<SeededDashboard> {
  const origin = originOf(baseURL);
  const req = page.request;
  const ds = await apiPost(req, origin, '/api/v1/datasources', { workspaceId, name: `Demo ${label}`, config: { type: 'demo' } });
  expect(ds.status, JSON.stringify(ds.body)).toBeLessThan(300);
  const datasourceId = unwrap<{ id: string }>(ds.body, 'datasource').id;
  const test = await apiPost(req, origin, `/api/v1/datasources/${datasourceId}/test`, {});
  expect(test.status, JSON.stringify(test.body)).toBe(200);
  // Known product bug (see embed-build-dashboard.e2e.ts): the demo read-only verdict is never OK.
  if (process.env.E2E_KNOWN_READONLY_BUGS === '1') {
    await svc.from('noesis_datasources').update({ status: 'active', last_error: null }).eq('id', datasourceId);
  }
  const set = await apiPost(req, origin, '/api/v1/datasets', demoDatasetBody(workspaceId, datasourceId, `Orders ${label}`, cacheTtlSeconds));
  expect(set.status, JSON.stringify(set.body)).toBeLessThan(300);
  const datasetId = unwrap<{ id: string }>(set.body, 'dataset').id;
  const dash = await apiPost(req, origin, '/api/v1/dashboards', { workspaceId, name: `Dash ${label}` });
  expect(dash.status, JSON.stringify(dash.body)).toBeLessThan(300);
  const dashboardId = unwrap<{ id: string }>(dash.body, 'dashboard').id;

  const q = (dims: { field: string; grain?: string }[], measures: string[], limit = 100) => ({
    datasetId,
    dimensions: dims,
    measures,
    filters: [],
    sort: [],
    limit,
  });
  const viz = { stacked: false, horizontal: false, showLegend: true, valueFormat: fmt };
  const charts = [
    { title: 'Revenue', type: 'kpi', query: q([], ['amount_inr']), position: { x: 0, y: 0, w: 3, h: 3 }, viz },
    { title: 'By region', type: 'bar', query: q([{ field: 'region' }], ['amount_inr']), position: { x: 3, y: 0, w: 5, h: 6 }, viz },
    { title: 'Monthly', type: 'line', query: q([{ field: 'order_date', grain: 'month' }], ['amount_inr']), position: { x: 8, y: 0, w: 4, h: 6 }, viz },
    { title: 'Orders area', type: 'area', query: q([{ field: 'order_date', grain: 'month' }], ['row_count']), position: { x: 0, y: 6, w: 6, h: 6 }, viz },
    { title: 'By category', type: 'donut', query: q([{ field: 'category' }], ['row_count']), position: { x: 6, y: 6, w: 6, h: 6 }, viz },
    {
      title: 'Detail',
      type: 'table',
      query: q([{ field: 'region' }, { field: 'category' }], ['row_count', 'amount_inr']),
      position: { x: 0, y: 12, w: 12, h: 6 },
      viz,
    },
  ];
  for (const c of charts) {
    const r = await apiPost(req, origin, `/api/v1/dashboards/${dashboardId}/charts`, { ...c, datasetId });
    expect(r.status, `${c.title}: ${JSON.stringify(r.body)}`).toBeLessThan(300);
  }
  return { datasourceId, datasetId, dashboardId, chartTitles: charts.map((c) => c.title) };
}
