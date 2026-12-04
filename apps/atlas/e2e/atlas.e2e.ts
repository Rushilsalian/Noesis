import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { bypassHeaders, expect, test } from './fixtures';
import { cleanup, hasAtlasData, mkEntitled, newRunId, signIn, skipReason, type Fixture } from './helpers';

// Atlas end-to-end (docs/specs/atlas.md section 9). Prerequisites, each reported as a skip reason:
//   - NOESIS_TEST_SUPABASE_* env (dev project) to create users/workspaces;
//   - micro-market boundaries and projects loaded on the dev project (atlas:load-boundaries, atlas:backfill);
//   - a reachable basemap (tiles.openfreemap.org) for the map canvas.
// Runs against BASE_URL (a preview) or a local `pnpm -F atlas start` on :3001. Never run against production.
test.skip(skipReason !== null, `prerequisite missing: ${skipReason ?? ''}`);
test.describe.configure({ mode: 'serial' });

const runId = newRunId();
const fixtures: Fixture[] = [];
let entitled: Fixture;
let free: Fixture;
let dataReady = false;

test.beforeAll(async () => {
  dataReady = await hasAtlasData();
  entitled = await mkEntitled(runId, 'ok', 'atlas');
  free = await mkEntitled(runId, 'free', 'free');
  fixtures.push(entitled, free);
});
test.afterAll(async () => {
  await cleanup(fixtures);
});

const FORBIDDEN = /\bprice\b|\bprices\b|₹|\brs\.?\s?\d|per sq\.? ?ft/i;

async function openMap(page: Page, ws: Fixture): Promise<void> {
  await signIn(page, ws.email, `/map?ws=${ws.slug}`);
  await expect(page.getByRole('heading', { name: 'Noesis Atlas' })).toBeVisible();
}

async function mapReady(page: Page): Promise<void> {
  await expect(page.getByRole('region', { name: /Map of MMR micro-markets/ })).toBeVisible();
  await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 30_000 });
  // The app sets this when MapLibre is idle with the choropleth painted.
  await page.waitForFunction(() => document.documentElement.dataset.atlasMapReady === '1', undefined, { timeout: 30_000 });
  await expect(page.getByRole('region', { name: 'Micro-market list, scrollable' })).toBeVisible({ timeout: 30_000 });
}

function rowsOf(page: Page) {
  return page.getByRole('region', { name: 'Micro-market list, scrollable' }).locator('tbody tr');
}

test('non-entitled workspace sees the not-enabled state and no data; API gives 403', async ({ page, request }) => {
  await openMap(page, free);
  await expect(page.getByText('Atlas is not enabled for your workspace')).toBeVisible();
  await expect(page.locator('canvas.maplibregl-canvas')).toHaveCount(0);
  const res = await page.request.get(`/api/v1/atlas/micromarkets?workspaceId=${free.workspaceId}`, { headers: bypassHeaders() });
  expect(res.status()).toBe(403);
  expect(((await res.json()) as { error: { code: string } }).error.code).toBe('atlas_plan_required');
  // signed-out API call
  const anon = await request.get(`/api/v1/atlas/micromarkets?workspaceId=${free.workspaceId}`, { headers: bypassHeaders() });
  expect(anon.status()).toBe(401);
});

test('a non-member gets 404 (plan state does not leak)', async ({ page }) => {
  await openMap(page, free);
  const res = await page.request.get(`/api/v1/atlas/micromarkets?workspaceId=${entitled.workspaceId}`, { headers: bypassHeaders() });
  expect(res.status()).toBe(404);
});

test('entitled workspace: map loads with canvas, legend, source line and attribution', async ({ page }) => {
  test.skip(!dataReady, 'prerequisite missing: no Atlas micro-markets/projects loaded on the dev project');
  await openMap(page, entitled);
  await mapReady(page);
  expect(await rowsOf(page).count()).toBeGreaterThanOrEqual(1);
  await expect(page.getByTestId('source-line').first()).toContainText(/As of/);
  await expect(page.locator('.maplibregl-ctrl-attribution')).toContainText(/OpenStreetMap/);
  await expect(page.getByLabel(/^Legend:/)).toBeVisible();
});

test('changing the metric or month range changes the list values (choropleth input)', async ({ page }) => {
  test.skip(!dataReady, 'prerequisite missing: no Atlas data loaded');
  await openMap(page, entitled);
  await mapReady(page);
  const snapshot = async (): Promise<string> => (await rowsOf(page).allInnerTexts()).join('|');
  const before = await snapshot();
  const summaryReq = page.waitForResponse((r) => r.url().includes('/api/v1/atlas/micromarkets/summary') && r.ok());
  await page.getByLabel('Metric').selectOption({ label: 'Units launched' });
  await expect(page.getByLabel(/^Legend:/)).toContainText(/Units launched/);
  await page.getByLabel('From month').fill('2024-01');
  await summaryReq;
  await expect.poll(snapshot, { timeout: 15_000 }).not.toBe(before);
});

test('detail panel shows KPIs, monthly trend charts, projects and source + as-of', async ({ page }) => {
  test.skip(!dataReady, 'prerequisite missing: no Atlas data loaded');
  await openMap(page, entitled);
  await mapReady(page);
  const trendsReq = page.waitForResponse((r) => r.url().includes('/api/v1/atlas/trends') && r.ok());
  await rowsOf(page).first().getByRole('button').first().click();
  const detail = page.getByTestId('detail-panel');
  await expect(detail).toBeVisible();
  await trendsReq;
  await expect(detail.getByRole('region', { name: 'Key figures' })).toBeVisible();
  await expect(detail.getByRole('region', { name: 'Monthly trends' }).locator('canvas, svg').first()).toBeVisible({ timeout: 15_000 });
  await expect(detail.getByTestId('source-line').first()).toContainText(/As of/);
  await expect(detail).toContainText(/proposed completion date \(as currently registered\)/i);
  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);
});

test('compare 4: four micro-markets, the fifth is disabled, comparison table has 4 rows', async ({ page }) => {
  test.skip(!dataReady, 'prerequisite missing: no Atlas data loaded');
  await openMap(page, entitled);
  await mapReady(page);
  test.skip((await rowsOf(page).count()) < 5, 'prerequisite missing: fewer than 5 micro-markets loaded');
  const boxes = page.getByRole('region', { name: 'Micro-market list, scrollable' }).getByRole('checkbox');
  for (let i = 0; i < 4; i++) await boxes.nth(i).check();
  await expect(boxes.nth(4)).toBeDisabled();
  await page.getByRole('button', { name: /^Compare \(4\)$/ }).click();
  const panel = page.getByTestId('compare-panel');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('button', { name: /^Remove .* from compare$/ })).toHaveCount(4);
});

test('CSV and PNG downloads carry attribution and as-of; no price or rupee text on the page', async ({ page }) => {
  test.skip(!dataReady, 'prerequisite missing: no Atlas data loaded');
  await openMap(page, entitled);
  await mapReady(page);

  const csvDl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export counts CSV' }).click();
  const csv = await csvDl;
  const text = await readFile(await csv.path(), 'utf8');
  expect(text).toMatch(/^﻿?# Source:/);
  expect(text).toMatch(/# Attribution: .*(MahaRERA|OpenStreetMap)/);
  expect(text).toMatch(/# As of: /);
  expect(text).toMatch(/# Filters: /);
  expect(text).not.toMatch(FORBIDDEN);

  await rowsOf(page).first().getByRole('button').first().click();
  const detail = page.getByTestId('detail-panel');
  await expect(detail).toBeVisible();
  const pngBtn = detail.getByRole('button', { name: /^Download PNG:/ }).first();
  await expect(pngBtn).toBeEnabled({ timeout: 15_000 });
  const pngDl = page.waitForEvent('download');
  await pngBtn.click();
  const png = await readFile(await (await pngDl).path());
  // PNG signature; the footer text (source, attribution, as-of) is asserted in the csv/export unit tests.
  expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const body = await page.locator('body').innerText();
  expect(body).not.toMatch(FORBIDDEN);
});
