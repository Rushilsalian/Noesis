import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test, type Request } from '@playwright/test';

// Local only (see playwright.config.ts). Needs `pnpm -F lineage build`. Playwright runs from apps/lineage.
const FIXTURES = join(resolve(process.cwd(), '..', '..'), 'tools/lineage-cli/tests/fixtures');
const A = join(FIXTURES, 'diff/basic/a.json');
const B = join(FIXTURES, 'diff/basic/b.json');
const EXPECTED = readFileSync(join(FIXTURES, 'diff/basic/expected.json'), 'utf8');

test.describe('/compare (signed out, local files)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('empty state, diff, downloads, graph legend; nothing is sent over the network', async ({ page }) => {
    const dataRequests: Request[] = [];
    page.on('request', (req) => {
      if (['fetch', 'xhr', 'websocket', 'eventsource', 'ping'].includes(req.resourceType())) dataRequests.push(req);
    });

    const response = await page.goto('/compare');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Compare two lineage files' })).toBeVisible();
    await expect(page.getByText('Choose both files to compare')).toBeVisible();
    await page.screenshot({ path: 'test-results/compare-empty.png', fullPage: true });

    const inputs = page.locator('input[type=file]');
    await inputs.nth(0).setInputFiles(A);
    await inputs.nth(1).setInputFiles(B);

    await expect(page.getByRole('region', { name: 'Summary' })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Findings/ })).toBeVisible();
    await expect(page.getByText('Removed, still referenced').first()).toBeVisible();
    await page.screenshot({ path: 'test-results/compare-findings.png', fullPage: true });

    await page.getByRole('tab', { name: /Nodes/ }).click();
    await expect(page.getByRole('region', { name: /Removed nodes/ })).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download diff JSON' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('lineage-diff.json');
    const saved = readFileSync((await download.path()) ?? '', 'utf8');
    expect(saved).toBe(EXPECTED);

    await page.getByRole('tab', { name: 'Graph' }).click();
    await expect(page.getByRole('list', { name: 'Graph legend' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Diagram' })).toBeVisible();
    await expect(page.locator('.react-flow__node').first()).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: 'test-results/compare-graph.png', fullPage: true });

    // Next prefetches the header links (`?_rsc=`, GET, own origin), and `/w` redirects signed-out visitors
    // to sign-in, which drops that parameter. Anything else would be a data request.
    const origin = new URL(page.url()).origin;
    const isPrefetch = (r: Request): boolean => {
      let first = r;
      for (let from = r.redirectedFrom(); from; from = from.redirectedFrom()) first = from;
      return [r, first].every((x) => x.method() === 'GET' && new URL(x.url()).origin === origin) && first.url().includes('_rsc=');
    };
    expect(dataRequests.filter((r) => !isPrefetch(r)).map((r) => r.url())).toEqual([]);
  });

  test('a file that is not a lineage graph shows an error', async ({ page }) => {
    await page.goto('/compare');
    await page.locator('input[type=file]').first().setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"nope": true}'),
    });
    await expect(page.getByRole('alert').first()).toContainText('bad.json');
  });

  test('merge downloads merged.json', async ({ page }) => {
    await page.goto('/compare');
    await page.getByText('Merge several files into one graph').click();
    await page.locator('input[type=file][multiple]').setInputFiles([
      join(FIXTURES, 'merge/sales.json'),
      join(FIXTURES, 'merge/crm.json'),
    ]);
    await expect(page.getByRole('list', { name: 'Files to merge' }).getByRole('listitem')).toHaveCount(2);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Merge and download/ }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('merged.json');
    const merged = JSON.parse(readFileSync((await download.path()) ?? '', 'utf8')) as { meta: { inputKind: string } };
    expect(merged.meta.inputKind).toBe('merge');
  });

  test('unused panel in the viewer: note, filters, focus, CSV', async ({ page }) => {
    await page.goto('/');
    await page.locator('input[type=file]').setInputFiles(join(FIXTURES, 'unused/categories.json'));
    await page.getByRole('button', { name: 'Unused' }).click();
    const panel = page.getByRole('complementary', { name: 'Unused objects' });
    await expect(panel).toContainText('Not referenced by database code; apps may still use it');
    await expect(panel).not.toContainText(/safe to drop/i);
    await page.screenshot({ path: 'test-results/unused-panel.png' });
    const [download] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: 'Export CSV' }).click()]);
    expect(download.suggestedFilename()).toMatch(/-unused\.csv$/);
    await panel.getByRole('list', { name: 'Unused object list' }).getByRole('button').first().click();
    await expect(page.getByRole('complementary', { name: /^Details for / })).toBeVisible();
  });
});
