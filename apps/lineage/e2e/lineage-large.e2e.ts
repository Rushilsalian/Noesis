import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test, type Page, type Request } from '@playwright/test';

// Playwright runs from apps/lineage.
const generator = resolve(process.cwd(), '..', '..', 'packages', 'lineage-viewer', 'bench', 'generate.ts');

// Local only (see playwright.config.ts). Needs `pnpm -F lineage build`.
// Opens a synthetic 20,000 node / 60,000 edge / 40 schema graph: WebGL overview first, then detail.

function trackDataRequests(page: Page): Request[] {
  const seen: Request[] = [];
  page.on('request', (req) => {
    // Next.js router prefetches of the header links (?_rsc=, sign-in redirect) are not graph data.
    const prefetch = req.method() === 'GET' && (req.url().includes('_rsc=') || new URL(req.url()).pathname === '/sign-in');
    if (!prefetch && ['fetch', 'xhr', 'websocket', 'eventsource', 'ping'].includes(req.resourceType())) seen.push(req);
  });
  return seen;
}

test.describe('large graph (20k nodes)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test.setTimeout(180_000);

  test('opens in the WebGL overview, switches to detail for a schema and back', async ({ page }) => {
    const dir = mkdtempSync(join(tmpdir(), 'noesis-lineage-large-'));
    const file = join(dir, 'large.json');
    execFileSync(process.execPath, [generator, file, '1', 'large']);
    await page.goto('/');
    const dataRequests = trackDataRequests(page);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.locator('input[type=file]').setInputFiles(file);
    // Parsing runs in a worker and shows progress while it works.
    await expect(page.getByText('Opened locally; nothing was uploaded.')).toBeVisible({ timeout: 120_000 });

    const overview = page.getByRole('group', { name: /^Overview map of 20,000 objects in 40 schemas/ });
    await expect(overview).toBeVisible({ timeout: 120_000 });
    await expect(page.getByText(/20,000 of 20,000 objects.*\(overview\)/)).toBeVisible();
    await expect(page.locator('canvas').first()).toBeVisible();
    // Text alternative: summary for assistive tech plus a list of the schemas.
    await expect(overview).toHaveAttribute('aria-describedby', /.+/);
    await page.getByRole('button', { name: /^Schemas \(40\)/ }).click();
    await expect(page.getByRole('region', { name: 'Schemas' }).getByRole('button')).toHaveCount(40);

    // Overview -> detail: open one schema (500 objects) in React Flow.
    await page.getByRole('button', { name: /^Open s01 / }).click();
    await expect(page.getByText(/^Schema s01/)).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText(/500 of 20,000 objects shown/).first()).toBeVisible();
    await expect(page.locator('.react-flow__node-object').first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('button', { name: 'Export PNG' })).toBeEnabled();

    // Detail -> overview, then search jumps to a node and opens its neighbourhood.
    await page.getByRole('button', { name: 'Back to overview' }).click();
    await expect(overview).toBeVisible();
    const search = page.getByRole('combobox');
    await search.fill('tbl_0100');
    await page.getByRole('option').first().click();
    await expect(page.getByLabel(/^Details for /)).toBeVisible();
    await page.getByRole('button', { name: 'Open neighbourhood' }).click();
    await expect(page.getByText(/^Neighbourhood/)).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('.react-flow__node-object').first()).toBeVisible({ timeout: 60_000 });

    expect(dataRequests.map((r) => `${r.method()} ${r.url()}`)).toEqual([]);
    expect(errors).toEqual([]);
    rmSync(dir, { recursive: true, force: true });
  });
});
