import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, type Page, type Request } from '@playwright/test';

// Local only (see playwright.config.ts). Needs `pnpm -F lineage build`.
// Playwright runs from apps/lineage.
const repoRoot = resolve(process.cwd(), '..', '..');
const GOLDEN = join(repoRoot, 'tools/lineage-cli/tests/fixtures/expected/lineage.json');
const VIEWER = join(repoRoot, 'tools/lineage-cli/src/noesis_lineage/viewer/viewer.html');
const PLACEHOLDER = '<script id="noesis-lineage-data" type="application/json"></script>';

/** Spec section 3: escape < > & U+2028 U+2029 so the JSON cannot end the script element. */
function escapeForScript(json: string): string {
  return json
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(new RegExp('\u2028', 'g'), '\\u2028')
    .replace(new RegExp('\u2029', 'g'), '\\u2029');
}

function trackDataRequests(page: Page): Request[] {
  const seen: Request[] = [];
  page.on('request', (req) => {
    // Next.js router prefetches of the header links (?_rsc=, sign-in redirect) are not graph data.
    const prefetch = req.method() === 'GET' && (req.url().includes('_rsc=') || new URL(req.url()).pathname === '/sign-in');
    if (!prefetch && ['fetch', 'xhr', 'websocket', 'eventsource', 'ping'].includes(req.resourceType())) {
      seen.push(req);
    }
  });
  return seen;
}

test.describe('lineage viewer (/, local file)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('open golden fixture, search, detail panel, filter, PNG export', async ({ page }) => {
    const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as { nodes: { type: string }[] };
    const total = golden.nodes.length;
    const views = golden.nodes.filter((n) => n.type === 'view').length;
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Lineage viewer' })).toBeVisible();
    // Armed after load: nothing opened from here on may fetch, XHR or upload.
    const dataRequests = trackDataRequests(page);

    await page.locator('input[type=file]').setInputFiles(GOLDEN);
    await expect(page.getByText('Opened locally; nothing was uploaded.')).toBeVisible();
    await expect(page.getByLabel('Lineage graph')).toBeVisible();
    await expect(page.getByText(new RegExp(`${total} of ${total} objects shown`))).toBeVisible({
      timeout: 30_000,
    });

    // search -> select -> detail panel
    const search = page.getByRole('combobox');
    await search.fill('vw_cst_ttl_hi');
    const option = page.getByRole('option').filter({ hasText: 'vw_cst_ttl_hi' }).first();
    await expect(option).toBeVisible();
    await option.click();
    const detail = page.getByLabel('Details for legacy.vw_cst_ttl_hi');
    await expect(detail).toBeVisible();
    await expect(detail).toContainText('vw_cst_ttl');
    await detail.getByRole('button', { name: 'Close details' }).click();
    await expect(detail).toBeHidden();

    // filter: hide views
    await page.getByText(/^Filters/).click();
    await page.getByRole('group', { name: 'Object type' }).getByLabel('view').uncheck();
    await expect(
      page.getByText(new RegExp(`${total - views} of ${total} objects shown`)),
    ).toBeVisible();
    await expect(page.getByText(/^Filters \(\d+\)/)).toBeVisible();
    await page.getByRole('button', { name: 'Reset filters' }).click();
    await expect(page.getByText(new RegExp(`${total} of ${total} objects shown`))).toBeVisible();

    // PNG export of the current view
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export PNG' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('lineage.png');
    const path = await download.path();
    const bytes = readFileSync(path);
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(bytes.length).toBeGreaterThan(2_000);

    expect(dataRequests.map((r) => `${r.method()} ${r.url()}`)).toEqual([]);
  });

  test('a schema-invalid file shows an error and makes no fetch or XHR', async ({ page }) => {
    await page.goto('/');
    const dataRequests = trackDataRequests(page);

    const good = JSON.parse(readFileSync(GOLDEN, 'utf8')) as Record<string, unknown>;
    const invalid = { ...good, schemaVersion: 2 };
    await page.locator('input[type=file]').setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(invalid)),
    });
    const alert = page.locator('main [role=alert]');
    await expect(alert).toContainText('Could not open bad.json');
    await expect(page.getByLabel('Lineage graph')).toHaveCount(0);

    await page.locator('input[type=file]').setInputFiles({
      name: 'broken.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{ not json'),
    });
    await expect(alert).toContainText('Could not open broken.json');

    await page.locator('input[type=file]').setInputFiles({
      name: 'dangling.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          ...good,
          edges: [{ ...(good.edges as object[])[0], to: '[x].[missing]' }],
        }),
      ),
    });
    await expect(alert).toContainText('Could not open dangling.json');
    expect(dataRequests.map((r) => r.url())).toEqual([]);
  });
});

test.describe('standalone lineage.html', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('makes zero non-file/blob requests when opened from file://', async ({ page }) => {
    const graph = JSON.parse(readFileSync(GOLDEN, 'utf8')) as {
      nodes: { id: string; name: string }[];
    };
    // Hostile node name: must survive as data and never break out of the script element.
    const first = graph.nodes[0];
    if (!first) throw new Error('golden fixture has no nodes');
    graph.nodes[0] = { ...first, name: '</script><img src=http://evil.test/x>&' };
    const viewer = readFileSync(VIEWER, 'utf8');
    expect(viewer.split(PLACEHOLDER)).toHaveLength(2);
    const payload = escapeForScript(JSON.stringify(graph));
    expect(payload).not.toMatch(new RegExp('[<>&\u2028\u2029]'));
    const html = viewer.replace(
      PLACEHOLDER,
      () => `<script id="noesis-lineage-data" type="application/json">${payload}</script>`,
    );

    const dir = mkdtempSync(join(tmpdir(), 'noesis-lineage-e2e-'));
    try {
      const file = join(dir, 'lineage.html');
      writeFileSync(file, html, 'utf8');

      const urls: string[] = [];
      page.on('request', (req) => urls.push(req.url()));
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));

      await page.goto(pathToFileURL(file).href);
      await expect(page.getByLabel('Lineage graph')).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole('heading', { level: 1, name: /^Lineage/ })).toBeVisible();
      await expect(page.getByText(/objects shown/)).toBeVisible();
      // the hostile name is rendered as text, not parsed as markup
      await expect(page.locator('img[src*="evil.test"]')).toHaveCount(0);

      // exercise the UI a bit: search and export must stay offline too
      await page.getByRole('combobox').fill('vw_cst');
      await page.getByRole('option').first().click();
      await expect(page.getByLabel(/^Details for /)).toBeVisible();
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Export PNG' }).click(),
      ]);
      expect(download.suggestedFilename()).toBe('lineage.png');

      const offending = urls.filter((u) => !/^(file|blob|data|about):/.test(u));
      expect(offending).toEqual([]);
      expect(errors).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// Share flow (CLI -> API -> /s/<slug>): see lineage-share.e2e.ts.
