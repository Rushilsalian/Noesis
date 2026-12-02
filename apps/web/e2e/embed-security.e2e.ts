import { expect as baseExpect, test } from '@playwright/test';
import { mkUser, newRunId, signIn, svc } from './helpers';
import {
  addMember,
  apiPost,
  cleanupEmbed,
  demoDatasetBody,
  leftoverCount,
  mkWorkspace,
  originOf,
  unwrap,
} from './embed-helpers';

const expect = baseExpect.configure({ timeout: 30_000 });

const runId = newRunId();
const slug = `e2e-${runId}-sec`;
const userIds: string[] = [];
const workspaceIds: string[] = [];

let workspaceId = '';
let datasourceId = '';
let datasetId = '';
let dashboardId = '';
let viewer: { id: string; email: string };
let owner: { id: string; email: string };
let outsider: { id: string; email: string };

test.beforeAll(async () => {
  owner = await mkUser(runId, 'sown');
  viewer = await mkUser(runId, 'sviw');
  outsider = await mkUser(runId, 'sout');
  userIds.push(owner.id, viewer.id, outsider.id);
  workspaceId = await mkWorkspace(slug, `E2E ${runId} security`, owner.id);
  workspaceIds.push(workspaceId);
  await addMember(workspaceId, viewer.id, 'viewer');
  // Service-role fixtures (the viewer must not be able to create any of these).
  const ds = await svc
    .from('noesis_datasources')
    .insert({ workspace_id: workspaceId, name: 'demo', type: 'demo', status: 'active' })
    .select('id')
    .single();
  datasourceId = ds.data?.id as string;
  const set = await svc
    .from('noesis_datasets')
    .insert({
      workspace_id: workspaceId,
      datasource_id: datasourceId,
      name: 'orders',
      source_kind: 'table',
      source_ref: JSON.stringify({ schema: 'public', table: 'noesis_demo_orders' }),
    })
    .select('id')
    .single();
  datasetId = set.data?.id as string;
  const dash = await svc
    .from('noesis_dashboards')
    .insert({ workspace_id: workspaceId, name: 'dash', slug: 'dash' })
    .select('id')
    .single();
  dashboardId = dash.data?.id as string;
});

test.afterAll(async () => {
  await cleanupEmbed(workspaceIds, userIds);
  expect(await leftoverCount(workspaceIds)).toBe(0);
});

test('a viewer is redirected away from editor routes and gets 403 from the write APIs', async ({ page, baseURL }) => {
  await signIn(page, viewer.email, `/app/${slug}/datasets`);
  await expect(page.getByTestId('datasets-page')).toBeVisible();
  // Viewers see no create control.
  await expect(page.getByTestId('new-dataset')).toHaveCount(0);

  for (const [from, to] of [
    [`/app/${slug}/datasources`, `/app/${slug}/datasets`],
    [`/app/${slug}/datasources/new`, `/app/${slug}/datasets`],
    [`/app/${slug}/datasets/new`, `/app/${slug}/datasets`],
    [`/app/${slug}/dashboards/${dashboardId}`, `/app/${slug}/dashboards/${dashboardId}/view`],
  ] as const) {
    await page.goto(from);
    await expect(page, from).toHaveURL(new RegExp(`${to.replace(/[/]/g, '\\/')}$`));
  }
  await page.goto(`/app/${slug}/dashboards/${dashboardId}/view`);
  await expect(page.getByTestId('dashboard-view')).toBeVisible();
  await expect(page.getByTestId('add-chart')).toHaveCount(0);
  await expect(page.getByTestId('publish')).toHaveCount(0);

  const origin = originOf(baseURL);
  const req = page.request;
  const w = await apiPost(req, origin, '/api/v1/datasources', {
    workspaceId,
    name: 'evil',
    config: { type: 'mysql', host: 'db.example.com', port: 3306, database: 'd', user: 'u', ssl: { mode: 'require' } },
    secret: { password: 'x' },
  });
  expect(w.status, JSON.stringify(w.body)).toBe(403);
  const d = await apiPost(req, origin, '/api/v1/datasets', demoDatasetBody(workspaceId, datasourceId, 'evil'));
  expect(d.status, JSON.stringify(d.body)).toBe(403);
  const b = await apiPost(req, origin, '/api/v1/dashboards', { workspaceId, name: 'evil' });
  expect(b.status, JSON.stringify(b.body)).toBe(403);
  const pub = await apiPost(req, origin, `/api/v1/dashboards/${dashboardId}/publish`, {});
  expect(pub.status, JSON.stringify(pub.body)).toBe(403);
  const ds = await req.get(`/api/v1/datasources?workspaceId=${workspaceId}`);
  expect(ds.status()).toBe(403);
  const tenants = await req.get(`/api/v1/datasets/${datasetId}/tenants`);
  expect(tenants.status()).toBe(403);
  const patch = await req.patch(`/api/v1/datasets/${datasetId}`, { headers: { origin }, data: { version: 1, name: 'evil' } });
  expect(patch.status()).toBe(403);
  const del = await req.delete(`/api/v1/datasets/${datasetId}`, { headers: { origin } });
  expect(del.status()).toBe(403);

  // Nothing was created or changed.
  const names = await svc.from('noesis_datasets').select('name').eq('workspace_id', workspaceId);
  expect((names.data ?? []).map((r: { name: string }) => r.name)).toEqual(['orders']);
  expect((await svc.from('noesis_dashboards').select('status').eq('id', dashboardId).single()).data?.status).toBe('draft');
  expect((await svc.from('noesis_datasources').select('id').eq('workspace_id', workspaceId)).data).toHaveLength(1);
});

test('a non-member gets 404 for the workspace pages and the APIs do not reveal it exists', async ({ page, baseURL }) => {
  await signIn(page, outsider.email, '/app');
  const res = await page.goto(`/app/${slug}/datasets`);
  expect(res?.status()).toBe(404);
  const r = await page.request.get(`/api/v1/datasets?workspaceId=${workspaceId}`);
  expect([403, 404]).toContain(r.status());
  const w = await apiPost(page.request, originOf(baseURL), '/api/v1/datasets', demoDatasetBody(workspaceId, datasourceId, 'evil'));
  expect([403, 404]).toContain(w.status);
  expect((await svc.from('noesis_datasets').select('id').eq('workspace_id', workspaceId)).data).toHaveLength(1);
});

test('unauthenticated API calls are rejected with 401', async ({ request, baseURL }) => {
  const res = await request.get(`/api/v1/datasets?workspaceId=${workspaceId}`);
  expect(res.status()).toBe(401);
  const post = await request.post('/api/v1/datasets', {
    headers: { origin: originOf(baseURL) },
    data: demoDatasetBody(workspaceId, datasourceId, 'evil'),
  });
  expect(post.status()).toBe(401);
  const q = await request.post('/api/v1/query/preview', { headers: { origin: originOf(baseURL) }, data: {} });
  expect(q.status()).toBe(401);
});

test('the API rejects a dataset on pg_catalog.pg_proc (and other tables) for a demo datasource', async ({ page, baseURL }) => {
  await signIn(page, owner.email, `/app/${slug}/datasets`);
  await expect(page.getByTestId('datasets-page')).toBeVisible();
  const origin = originOf(baseURL);
  const body = (table: { schema: string; table: string }, name: string) => ({
    ...demoDatasetBody(workspaceId, datasourceId, name),
    source: table,
  });

  // Control: the demo orders table is accepted.
  const ok = await apiPost(page.request, origin, '/api/v1/datasets', body({ schema: 'public', table: 'noesis_demo_orders' }, `ok ${runId}`));
  expect(ok.status, JSON.stringify(ok.body)).toBeLessThan(300);
  const okId = unwrap<{ id: string }>(ok.body, 'dataset').id;

  for (const [i, src] of [
    { schema: 'pg_catalog', table: 'pg_proc' },
    { schema: 'information_schema', table: 'columns' },
    { schema: 'public', table: 'noesis_workspaces' },
    { schema: 'public', table: 'noesis_datasources' },
    { schema: 'auth', table: 'users' },
    { schema: 'pg_catalog', table: 'noesis_demo_orders' },
  ].entries()) {
    const r = await apiPost(page.request, origin, '/api/v1/datasets', body(src, `evil ${runId} ${i}`));
    expect(r.status, `${src.schema}.${src.table}: ${JSON.stringify(r.body).slice(0, 300)}`).toBeGreaterThanOrEqual(400);
    expect(r.status).toBeLessThan(500);
    expect(JSON.stringify(r.body)).not.toMatch(/stack|at .*\(.*:\d+/);
  }

  // Re-pointing an existing demo dataset at pg_proc is rejected too, and the stored source is unchanged.
  const patch = await page.request.patch(`/api/v1/datasets/${okId}`, {
    headers: { origin },
    data: { version: 1, source: { schema: 'pg_catalog', table: 'pg_proc' } },
  });
  expect(patch.status()).toBeGreaterThanOrEqual(400);
  expect(patch.status()).toBeLessThan(500);

  const rows = await svc.from('noesis_datasets').select('name, source_ref').eq('workspace_id', workspaceId);
  const refs = (rows.data ?? []).map((r: { source_ref: string }) => r.source_ref);
  expect(refs.some((r) => /pg_proc|pg_catalog|information_schema|noesis_workspaces|noesis_datasources|auth/.test(r))).toBe(false);
  expect((rows.data ?? []).filter((r: { name: string }) => r.name.startsWith('evil'))).toHaveLength(0);
});
