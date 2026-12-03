import { expect, test } from '@playwright/test';
import { cleanup, hasAtlasData, mkEntitled, newRunId, pct, signIn, skipReason, type Fixture } from './helpers';

// Atlas map performance gate (docs/specs/atlas.md section 9, TechnicalArchitecture.md section 10):
// 20 cold-cache loads, navigation start -> MapLibre idle with the choropleth painted; gate p95 < 3 s.
// Target comes from BASE_URL (a Vercel preview). Never point it at production.
const baseUrl = process.env.BASE_URL;
const RUNS = Number(process.env.ATLAS_PERF_RUNS ?? 20);
const GATE_P95_MS = 3000;

test.skip(!baseUrl, 'prerequisite missing: set BASE_URL to the Vercel preview URL');
test.skip(skipReason !== null, `prerequisite missing: ${skipReason ?? ''}`);
test.skip(
  !!baseUrl && /^(www\.)?noesis-atlas\.vercel\.app$/.test(new URL(baseUrl).hostname),
  'refusing to run the perf load against the production deployment',
);

/**
 * Painted signal. The app exposes no map handle, so "idle with choropleth painted" is derived from
 * what is observable: the WebGL canvas exists, the shapes and summary responses have arrived, the
 * micro-market list shows numeric values, and two animation frames have elapsed after that (MapLibre
 * renders feature-state changes on the next frame; the list and the map are driven by the same
 * summary state). Start is navigationStart of a fresh context (cold HTTP cache).
 */
test('cold map load p95 < 3 s', async ({ browser }) => {
  test.setTimeout(30 * 60_000);
  test.skip(!(await hasAtlasData()), 'prerequisite missing: no Atlas data loaded on the dev project');
  const runId = newRunId();
  const fx: Fixture = await mkEntitled(runId, 'perf', 'atlas');
  const samples: number[] = [];
  let region = 'unknown';
  try {
    for (let i = 0; i < RUNS; i++) {
      const context = await browser.newContext(); // fresh context: empty HTTP cache and storage
      const page = await context.newPage();
      await signIn(page, fx.email, '/map?ws=' + fx.slug);
      await page.getByRole('heading', { name: 'Noesis Atlas' }).waitFor();
      // Cold measurement: clear cache by reloading into a new navigation within the same fresh session
      // is not cold; instead open a second fresh context sharing only the auth cookies.
      const state = await context.storageState();
      await context.close();
      const cold = await browser.newContext({ storageState: state });
      const p = await cold.newPage();
      let shapes = false;
      let summary = false;
      p.on('response', (r) => {
        if (r.url().includes('/api/v1/atlas/micromarkets/summary')) summary = r.ok();
        else if (r.url().includes('/api/v1/atlas/micromarkets?')) shapes = r.ok();
      });
      const t0 = Date.now();
      await p.goto('/map?ws=' + fx.slug, { waitUntil: 'commit' });
      await p.locator('canvas.maplibregl-canvas').waitFor({ timeout: 30_000 });
      await expect.poll(() => shapes && summary, { timeout: 30_000, intervals: [25] }).toBe(true);
      await p
        .getByRole('region', { name: 'Micro-market list, scrollable' })
        .locator('tbody tr td:nth-child(3)')
        .first()
        .waitFor({ timeout: 30_000 });
      await p.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
      samples.push(Date.now() - t0);
      region = response_region(await p.evaluate(() => navigator.language));
      await cold.close();
    }
  } finally {
    await cleanup([fx]);
  }
  const p50 = Math.round(pct(samples, 50));
  const p95 = Math.round(pct(samples, 95));
  console.log(
    `atlas-perf n=${samples.length} p50=${p50}ms p95=${p95}ms max=${Math.max(...samples)}ms gate<${GATE_P95_MS}ms client=${region} samples=${samples.join(',')}`,
  );
  expect(samples.length).toBe(RUNS);
  expect(p95).toBeLessThan(GATE_P95_MS);
});

function response_region(lang: string): string {
  return `${process.env.PERF_CLIENT_REGION ?? 'unspecified'} (browser lang ${lang})`;
}
