import { expect, protectContext, test } from './fixtures';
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
 * Painted signal: the app sets document.documentElement.dataset.atlasMapReady = '1' when MapLibre is
 * idle with the choropleth painted. Start is navigationStart of a fresh context (cold HTTP cache).
 */
test('cold map load p95 < 3 s', async ({ browser }) => {
  test.setTimeout(30 * 60_000);
  // ATLAS_PERF_BOUNDARIES_ONLY=1 measures the map with micro-markets loaded but no projects yet
  // (choropleth painted with zero counts). Report such runs as boundaries-only.
  const boundariesOnly = process.env.ATLAS_PERF_BOUNDARIES_ONLY === '1';
  test.skip(
    !boundariesOnly && !(await hasAtlasData()),
    'prerequisite missing: no Atlas data loaded on the dev project (set ATLAS_PERF_BOUNDARIES_ONLY=1 to measure boundaries only)',
  );
  const runId = newRunId();
  const fx: Fixture = await mkEntitled(runId, 'perf', 'atlas');
  const samples: number[] = [];
  let region = 'unknown';
  try {
    for (let i = 0; i < RUNS; i++) {
      const context = await browser.newContext(); // fresh context: empty HTTP cache and storage
      await protectContext(context);
      const page = await context.newPage();
      await signIn(page, fx.email, '/map?ws=' + fx.slug);
      await page.getByRole('heading', { name: 'Noesis Atlas' }).waitFor();
      // Cold measurement: clear cache by reloading into a new navigation within the same fresh session
      // is not cold; instead open a second fresh context sharing only the auth cookies.
      const state = await context.storageState();
      await context.close();
      const cold = await browser.newContext({ storageState: state });
      await protectContext(cold);
      const p = await cold.newPage();
      const t0 = Date.now();
      await p.goto('/map?ws=' + fx.slug, { waitUntil: 'commit' });
      // Painted signal set by the app: MapLibre idle with the choropleth painted.
      await p.waitForFunction(() => document.documentElement.dataset.atlasMapReady === '1', undefined, {
        timeout: 30_000,
        polling: 25,
      });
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
