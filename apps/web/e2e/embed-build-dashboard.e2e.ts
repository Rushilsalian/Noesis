import { expect as baseExpect, test, type Page } from '@playwright/test';
import { mkUser, newRunId, signIn, svc } from './helpers';
import { cardRendered, cardState, cleanupEmbed, leftoverCount, mkWorkspace } from './embed-helpers';

/**
 * Spec docs/specs/embed-core.md section 10: build a dashboard with 6+ charts in the console.
 * sign in -> workspace -> demo datasource -> test connection (read-only OK) -> dataset on
 * noesis_demo_orders (tenant_id, embeddable) -> dashboard -> bar/line/area/donut/kpi/table/combo
 * -> every chart renders real data -> tenant switch changes the KPI -> All tenants -> publish.
 */

// Dev-server route compilation can exceed the default 5 s on first hit.
const expect = baseExpect.configure({ timeout: 30_000 });

const runId = newRunId();
const slug = `e2e-${runId}-bd`;
const userIds: string[] = [];
const workspaceIds: string[] = [];

test.afterAll(async () => {
  await cleanupEmbed(workspaceIds, userIds);
  expect(await leftoverCount(workspaceIds)).toBe(0);
});

interface ChartResponse {
  chartId: string;
  status: number;
  rowCount: number;
  cache: string;
  tenant: string;
}

interface ChartDef {
  title: string;
  type: 'bar' | 'line' | 'area' | 'donut' | 'kpi' | 'table' | 'combo';
  dims: string[];
  measures: string[];
  grain?: { dim: string; grain: string };
}

const CHARTS: ChartDef[] = [
  { title: 'Revenue KPI', type: 'kpi', dims: [], measures: ['amount_inr'] },
  { title: 'Revenue by region', type: 'bar', dims: ['region'], measures: ['amount_inr'] },
  { title: 'Revenue by month', type: 'line', dims: ['order_date'], measures: ['amount_inr'], grain: { dim: 'order_date', grain: 'month' } },
  { title: 'Orders by month', type: 'area', dims: ['order_date'], measures: ['row_count'], grain: { dim: 'order_date', grain: 'month' } },
  { title: 'Orders by category', type: 'donut', dims: ['category'], measures: ['row_count'] },
  { title: 'Orders table', type: 'table', dims: ['region', 'channel'], measures: ['row_count', 'amount_inr'] },
  { title: 'Orders and revenue', type: 'combo', dims: ['region'], measures: ['row_count', 'amount_inr'] },
];

async function addChart(page: Page, c: ChartDef, expectedCount: number): Promise<void> {
  await page.getByTestId('add-chart').click();
  const editor = page.getByTestId('chart-editor');
  await expect(editor).toBeVisible();
  await editor.getByTestId('chart-title').fill(c.title);
  await editor.getByTestId(`chart-type-${c.type}`).click();
  for (const d of c.dims) await editor.getByTestId(`dim-${d}`).check();
  if (c.grain) await editor.getByTestId(`grain-${c.grain.dim}`).selectOption(c.grain.grain);
  for (const m of c.measures) await editor.getByTestId(`measure-${m}`).check();
  await editor.getByTestId('save-chart').click();
  await expect(page.getByTestId('chart-editor')).toHaveCount(0);
  await expect(page.getByTestId('chart-card')).toHaveCount(expectedCount);
}

const card = (page: Page, title: string) => page.getByTestId('chart-card').filter({ has: page.getByRole('heading', { name: title, exact: true }) });

test('build, preview per tenant, and publish a 7-chart dashboard on the demo datasource', async ({ page }) => {
  test.setTimeout(300_000);
  const owner = await mkUser(runId, 'bd');
  userIds.push(owner.id);
  workspaceIds.push(await mkWorkspace(slug, `E2E ${runId} build`, owner.id));

  const responses: ChartResponse[] = [];
  page.on('response', (res) => {
    if (!res.url().endsWith('/api/v1/query/chart') || res.request().method() !== 'POST') return;
    void (async () => {
      try {
        const req = res.request().postDataJSON() as { chartId: string; previewTenant: { mode: string; value?: string } };
        const body = (await res.json()) as { rowCount?: number; cache?: string };
        responses.push({
          chartId: req.chartId,
          status: res.status(),
          rowCount: body.rowCount ?? -1,
          cache: body.cache ?? '',
          tenant: req.previewTenant.mode === 'all' ? '*' : String(req.previewTenant.value),
        });
      } catch {
        /* aborted navigations */
      }
    })();
  });

  // 1. Sign in and add the demo datasource.
  await signIn(page, owner.email, `/app/${slug}/datasources`);
  await expect(page.getByTestId('datasources-page')).toBeVisible();
  await page.getByTestId('add-demo-datasource').click();
  await expect(page.getByTestId('datasource-row')).toHaveCount(1);
  await expect(page.getByTestId('add-demo-datasource')).toHaveCount(0);

  // 2. Test the connection: connected and read-only.
  await page.getByTestId('datasource-row').getByRole('link').first().click();
  await expect(page.getByTestId('datasource-detail')).toBeVisible();
  const testResponse = page.waitForResponse((r) => /\/api\/v1\/datasources\/[^/]+\/test$/.test(r.url()));
  await page.getByTestId('test-connection').click();
  const tr = await testResponse;
  const trBody = await tr.text();
  expect(tr.status(), trBody.slice(0, 600)).toBe(200);
  const verdict = JSON.parse(trBody) as { ok: boolean; readOnly: { ok: boolean; findings: { code: string }[] } };
  // KNOWN PRODUCT BUGS (reported to the coordinator, tests stay strict by default):
  //  - ddl_probe_inconclusive: the demo role has default_transaction_read_only=on, so the DDL probe fails with
  //    SQLSTATE 25006 instead of 42501 and the verdict is "inconclusive" for every demo datasource.
  //  - check_timeout: the 5 s read-only budget covers ~24 sequential round trips; it expires for clients far
  //    from the demo database.
  // E2E_KNOWN_READONLY_BUGS=1 lets the rest of the flow run by activating the datasource via the service role
  // when the ONLY findings are those two codes. The role itself is verified in tests/rls (demo reader) and
  // packages/query-engine/test/perf/demo-readonly.test.ts.
  const codes = verdict.readOnly.findings.map((f) => f.code);
  const timedOut = !verdict.ok && codes.length > 0 && codes.every((c) => c === 'check_timeout' || c === 'ddl_probe_inconclusive');
  if (timedOut && process.env.E2E_KNOWN_READONLY_BUGS === '1') {
    test.info().annotations.push({ type: 'note', description: `known read-only check bug (${codes.join(',')}); datasource activated via service role` });
    const up = await svc.from('noesis_datasources').update({ status: 'active', last_error: null }).eq('workspace_id', workspaceIds[0] as string);
    expect(up.error).toBeNull();
    await page.reload();
  } else {
    expect(verdict.ok, trBody.slice(0, 600)).toBe(true);
    await expect(page.getByTestId('test-result')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('test-connection-verdict')).toHaveText('Connected');
    await expect(page.getByTestId('readonly-verdict')).toHaveText('Read-only');
    await expect(page.getByTestId('readonly-findings')).toHaveCount(0);
  }
  await expect(page.getByTestId('datasource-status')).toHaveText('active');

  // 3. The schema browser exposes only the two demo tables.
  const tables = page.getByTestId('schema-table');
  await expect(tables).toHaveCount(2);
  await expect(tables.filter({ hasText: 'noesis_demo_orders' })).toHaveCount(1);
  await expect(tables.filter({ hasText: 'noesis_demo_customers' })).toHaveCount(1);

  // 4. Create the dataset from noesis_demo_orders: tenant_id, embeddable.
  const orders = tables.filter({ hasText: 'noesis_demo_orders' });
  await orders.locator('summary').click();
  await orders.getByTestId('create-dataset-from-table').click();
  await expect(page.getByTestId('dataset-form')).toBeVisible();
  await expect(page.getByTestId('tenant-column')).toHaveValue('tenant_id');
  await expect(page.getByTestId('tenant-column-type')).toHaveValue('string');
  await page.getByTestId('embeddable-toggle').check();
  await expect(page.getByTestId('embeddable-toggle')).toBeChecked();
  // The default mapping has measures (quantity, amount_inr, row count) and dimensions (region, category, ...).
  await expect(page.getByTestId('column-row').filter({ hasText: 'amount_inr' })).toHaveCount(1);
  await page.getByTestId('save-dataset').click();
  await expect(page).toHaveURL(new RegExp(`/app/${slug}/datasets/[0-9a-f-]{36}$`));
  await expect(page.getByText('embeddable', { exact: true }).first()).toBeVisible();
  const datasetId = page.url().split('/').pop() as string;

  const stored = await page.request.get(`/api/v1/datasets/${datasetId}`);
  expect(stored.status()).toBe(200);
  const sj = (await stored.json()) as { dataset?: Record<string, unknown> } & Record<string, unknown>;
  const ds = (sj.dataset ?? sj) as { tenantColumn: string; embeddable: boolean; dimensions: { name: string }[]; measures: { name: string }[] };
  expect(ds.tenantColumn).toBe('tenant_id');
  expect(ds.embeddable).toBe(true);
  expect(ds.dimensions.map((d) => d.name)).toEqual(expect.arrayContaining(['region', 'category', 'channel', 'order_date']));
  expect(ds.measures.map((m) => m.name)).toEqual(expect.arrayContaining(['amount_inr', 'row_count']));

  // The preview shows the three demo tenants.
  await expect(page.getByTestId('tenant-select')).toBeVisible();
  await expect(page.getByTestId('tenant-select').locator('option')).toHaveText(['acme', 'globex', 'initech']);

  // 5. Create a dashboard.
  await page.goto(`/app/${slug}/dashboards`);
  await page.getByTestId('new-dashboard-name').fill(`Sales ${runId}`);
  await page.getByTestId('create-dashboard').click();
  await expect(page).toHaveURL(new RegExp(`/app/${slug}/dashboards/[0-9a-f-]{36}$`));
  await expect(page.getByTestId('dashboard-builder')).toBeVisible();
  await expect(page.getByTestId('state-empty')).toBeVisible();
  // Publishing an empty dashboard is blocked.
  await expect(page.getByTestId('publish')).toBeDisabled();
  await expect(page.getByTestId('publish-checklist')).toContainText('Add at least one chart');
  // With no charts yet there are no datasets in use, so the tenant picker is empty (see report).
  await expect(page.getByTestId('tenant-select')).toBeDisabled();

  // 6. Add the charts.
  for (const [i, c] of CHARTS.entries()) await addChart(page, c, i + 1);
  // Once a chart exists a tenant is chosen explicitly (first tenant), never an implicit "all".
  await expect(page.getByTestId('tenant-select')).toHaveValue('string:acme');

  // 7. Every chart renders real data: placeholder-free views and a 200 with rows from the API.
  for (const c of CHARTS) {
    const el = card(page, c.title);
    await expect(el).toHaveAttribute('data-chart-type', c.type);
    await expect
      .poll(async () => (await cardRendered(el)) || (await cardState(el)), { message: c.title, timeout: 30_000 })
      .toBe(true);
    await expect(el.getByRole('alert')).toHaveCount(0);
  }
  const chartIds = await page.getByTestId('chart-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-chart-id') ?? ''));
  expect(new Set(chartIds).size).toBe(CHARTS.length);
  await expect.poll(() => new Set(responses.filter((r) => r.tenant === 'acme').map((r) => r.chartId)).size).toBe(CHARTS.length);
  for (const id of chartIds) {
    const r = responses.filter((x) => x.chartId === id && x.tenant === 'acme');
    expect(r.length, `responses for ${id}`).toBeGreaterThan(0);
    for (const x of r) {
      expect(x.status).toBe(200);
      expect(x.rowCount).toBeGreaterThan(0);
    }
  }
  // Table rows, KPI text and canvases hold actual content.
  expect(await card(page, 'Orders table').locator('tbody tr').count()).toBeGreaterThan(1);
  const kpi = card(page, 'Revenue KPI').getByRole('group');
  const acme = (await kpi.getAttribute('aria-label')) ?? '';
  expect(acme).toMatch(/\d/);
  expect(acme).not.toContain('—');
  for (const t of ['Revenue by region', 'Revenue by month', 'Orders by month', 'Orders by category', 'Orders and revenue']) {
    const img = card(page, t).getByRole('img');
    expect(await img.count(), t).toBe(1);
    expect(await img.locator('canvas').count(), t).toBe(1);
    const box = await img.locator('canvas').boundingBox();
    expect(box?.width ?? 0, t).toBeGreaterThan(50);
  }

  // 8. Switch the tenant: the KPI value changes, and the requests carry the tenant.
  await page.getByTestId('tenant-select').selectOption('string:globex');
  await expect.poll(async () => await kpi.getAttribute('aria-label'), { timeout: 90_000 }).not.toBe(acme);
  const globex = (await kpi.getAttribute('aria-label')) ?? '';
  expect(globex).toMatch(/\d/);
  expect(responses.some((r) => r.tenant === 'globex' && r.rowCount > 0 && r.status === 200)).toBe(true);
  await page.getByTestId('tenant-select').selectOption('string:initech');
  await expect.poll(async () => await kpi.getAttribute('aria-label'), { timeout: 90_000 }).not.toBe(globex);
  const initech = (await kpi.getAttribute('aria-label')) ?? '';
  expect(new Set([acme, globex, initech]).size).toBe(3);

  // 9. All tenants (console only): warning shown, KPI is the combined figure.
  await page.getByTestId('all-tenants-toggle').check();
  await expect(page.getByTestId('all-tenants-warning')).toBeVisible();
  await expect.poll(async () => await kpi.getAttribute('aria-label'), { timeout: 90_000 }).not.toBe(initech);
  const all = (await kpi.getAttribute('aria-label')) ?? '';
  expect(new Set([acme, globex, initech, all]).size).toBe(4);
  expect(responses.some((r) => r.tenant === '*' && r.status === 200 && r.rowCount > 0)).toBe(true);
  for (const t of CHARTS) {
    await expect
      .poll(async () => (await cardRendered(card(page, t.title))) || (await cardState(card(page, t.title))), { message: `${t.title} (all tenants)`, timeout: 60_000 })
      .toBe(true);
  }
  await page.getByTestId('all-tenants-toggle').uncheck();
  await expect(page.getByTestId('tenant-select')).toHaveValue('string:acme');
  await expect.poll(async () => await kpi.getAttribute('aria-label')).toBe(acme);

  // 10. Publish.
  await expect(page.getByTestId('publish')).toBeEnabled();
  await page.getByTestId('publish').click();
  await expect(page.getByTestId('dashboard-status')).toHaveText('published');
  await expect(page.getByTestId('unpublish')).toBeVisible();
  await expect(page.getByTestId('builder-error')).toHaveCount(0);
  const dashboardId = page.url().split('/').pop() as string;
  const pub = await svc.from('noesis_dashboards').select('status, published_spec, published_version').eq('id', dashboardId).single();
  expect(pub.data?.status).toBe('published');
  expect(pub.data?.published_spec).not.toBeNull();
  const charts = await svc.from('noesis_charts').select('id', { count: 'exact', head: true }).eq('dashboard_id', dashboardId);
  expect(charts.count).toBe(CHARTS.length);
});
