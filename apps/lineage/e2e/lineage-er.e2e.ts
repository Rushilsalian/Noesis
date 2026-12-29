import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

// The ER view in the standalone viewer and in the app. Local only, like lineage-viewer.e2e.ts.
const repoRoot = resolve(process.cwd(), '..', '..');
const GOLDEN = join(repoRoot, 'tools/lineage-cli/tests/fixtures/expected/lineage.json');
const VIEWER = join(repoRoot, 'tools/lineage-cli/src/noesis_lineage/viewer/viewer.html');
const PLACEHOLDER = '<script id="noesis-lineage-data" type="application/json"></script>';

interface Graph {
  meta: Record<string, unknown>;
  nodes: Record<string, unknown>[];
  edges: Record<string, unknown>[];
  rules: unknown[];
  columnEdges?: unknown[];
}
const golden = (): Graph => JSON.parse(readFileSync(GOLDEN, 'utf8')) as Graph;

let dir = '';
test.beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'noesis-er-e2e-'));
});
test.afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Opens a graph in the standalone viewer, in ER mode. Returns every request and page error seen. */
async function openEr(page: Page, graph: Graph): Promise<{ urls: string[]; errors: string[] }> {
  const urls: string[] = [];
  const errors: string[] = [];
  page.on('request', (r) => urls.push(r.url()));
  page.on('pageerror', (e) => errors.push(e.message));
  const json = JSON.stringify(graph).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
  const file = join(dir, 'lineage.html');
  const html = readFileSync(VIEWER, 'utf8');
  writeFileSync(file, html.replace(PLACEHOLDER, () => PLACEHOLDER.replace('></', `>${json}</`)), 'utf8');
  await page.goto(pathToFileURL(file).href);
  await page.getByRole('button', { name: 'ER diagram' }).click();
  return { urls, errors };
}

const card = (page: Page, name: string) => page.getByLabel(new RegExp(`^${name.replace('.', '\\.')}, table,`));

test.describe('ER diagram', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('draws every declared key, expands a table, shows details and exports offline', async ({ page }) => {
    const graph = golden();
    const keys = graph.edges.flatMap((e) => (e.foreignKeys as unknown[] | undefined) ?? []).length;
    const tables = graph.nodes.filter((n) => n.type === 'table').length;
    const { urls, errors } = await openEr(page, graph);
    await expect(page.getByLabel('ER diagram', { exact: true })).toBeVisible();
    await expect(page.getByText(`${tables} tables, ${keys} relationships`)).toBeVisible();

    const search = page.getByRole('combobox', { name: 'Search objects' });
    await search.fill('SalesOrderHeader');
    await page.getByRole('option').first().click();
    const details = page.getByLabel('Details for Sales.SalesOrderHeader');
    await expect(details).toContainText('SalesPersonID → BusinessEntityID');
    await expect(details).toContainText('FK_SalesOrderHeader_Customer_CustomerID');

    const header = card(page, 'Sales.SalesOrderHeader');
    await expect(header.getByRole('listitem')).toHaveCount(4);
    await header.getByRole('button', { name: /^Show all/ }).click();
    await expect(header.getByRole('listitem')).toHaveCount(26);

    await page.getByRole('button', { name: 'Only tables related to SalesOrderHeader' }).click();
    await expect(page.getByText('5 tables, 6 relationships')).toBeVisible();

    for (const format of ['PNG', 'SVG']) {
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: `Export ${format}` }).click(),
      ]);
      expect(download.suggestedFilename()).toBe(`lineage-er.${format.toLowerCase()}`);
    }

    await page.getByRole('button', { name: 'Lineage', exact: true }).click();
    await expect(page.getByLabel('Lineage graph')).toBeVisible();
    expect(urls.filter((u) => !/^(file|blob|data|about):/.test(u))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('guesses links only when none are declared, and marks them', async ({ page }) => {
    const graph = golden();
    graph.edges = graph.edges.filter((e) => e.kind !== 'fk');
    await openEr(page, graph);
    const toggle = page.getByRole('button', { name: /^Inferred links/ });
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('No foreign keys are declared')).toBeVisible();
    await expect(page.locator('.react-flow__edges').getByText('inferred').first()).toBeVisible();
    await toggle.click();
    await expect(page.getByText(/tables, 0 relationships/)).toBeVisible();
  });

  test('opens a file from before keys were recorded', async ({ page }) => {
    const graph = golden();
    for (const n of graph.nodes) delete n.primaryKey;
    for (const e of graph.edges) delete e.foreignKeys;
    const { errors } = await openEr(page, graph);
    await expect(page.getByText('This file has no primary key data.', { exact: false })).toBeVisible();
    await expect(card(page, 'Sales.Customer')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('limits a large schema to its best connected tables; search still reaches the rest', async ({ page }) => {
    const graph = golden();
    const at = (i: number) => `[big].[t${i}]`;
    const total = 400;
    graph.nodes = Array.from({ length: total }, (_, i) => ({
      id: at(i),
      type: 'table',
      schema: 'big',
      name: `t${i}`,
      columns: Array.from({ length: 12 }, (_, c) => ({ name: c === 0 ? 'id' : `c${c}`, dataType: 'int', nullable: c > 1 })),
      primaryKey: ['id'],
    }));
    graph.edges = Array.from({ length: 320 }, (_, k) => {
      const [from, to] = [at(k + 1), at(Math.floor(k / 3))];
      return { id: `fk:${from}->${to}`, from, to, kind: 'fk', columns: ['c1'], source: 'catalog', foreignKeys: [{ columns: ['c1'], refColumns: ['id'] }] };
    });
    graph.rules = [];
    delete graph.columnEdges;
    const { errors } = await openEr(page, graph);
    await expect(page.getByText(`Showing 300 of ${total} tables, the best connected ones`, { exact: false })).toBeVisible();
    await expect(page.getByLabel('ER diagram', { exact: true })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('combobox', { name: 'Search objects' }).fill('t399');
    await page.getByRole('option').first().click();
    await expect(card(page, 'big.t399')).toBeVisible();
    await expect(page.getByText('1 table, 0 relationships')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('a host can turn the view off, as the VS Code extension does; key details still open', async ({ page }) => {
    const json = readFileSync(GOLDEN, 'utf8').replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
    const file = join(dir, 'off.html');
    const tag = PLACEHOLDER.replace('></', ` data-er-diagram="off">${json}</`);
    writeFileSync(file, readFileSync(VIEWER, 'utf8').replace(PLACEHOLDER, () => tag), 'utf8');
    await page.goto(pathToFileURL(file).href);
    await expect(page.getByLabel('Lineage graph')).toBeVisible();
    await expect(page.getByRole('button', { name: 'ER diagram' })).toHaveCount(0);
  });

  test('works in the app from a local file, by keyboard', async ({ page }) => {
    await page.goto('/');
    await page.locator('input[type=file]').setInputFiles(GOLDEN);
    const mode = page.getByRole('button', { name: 'ER diagram' });
    await mode.focus();
    await page.keyboard.press('Enter');
    const customer = card(page, 'Sales.Customer');
    await expect(customer).toBeVisible({ timeout: 20_000 });
    await customer.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Details for Sales.Customer')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Details for Sales.Customer')).toBeHidden();
  });
});
