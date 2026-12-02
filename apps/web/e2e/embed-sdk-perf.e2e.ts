import { expect, test, type Page } from '@playwright/test';
import { svc } from './helpers';

/**
 * SDK performance: time from navigation to the first chart painted in the example host, on cache
 * hits and misses (docs/specs/embed-sdk.md section 10; budget hit p95 < 1.5 s).
 *
 * Skipped unless NOESIS_EMBED_E2E=1 and NOESIS_NEXTJS_HOST_URL (deployed examples/nextjs-host) are set.
 * Optional: NOESIS_DEMO_WORKSPACE_ID (purges its query cache to measure misses), PERF_N (default 20),
 * PERF_ASSERT=1 to enforce the budget (only meaningful from a client near syd1). Prints `PERF {...}` lines.
 */
const host = process.env.NOESIS_NEXTJS_HOST_URL ?? '';
test.skip(process.env.NOESIS_EMBED_E2E !== '1' || host === '', 'set NOESIS_EMBED_E2E=1 and NOESIS_NEXTJS_HOST_URL');
test.use({ baseURL: host || undefined });

const N = Math.max(3, Number(process.env.PERF_N ?? 20) || 20);
const pct = (xs: number[], p: number) =>
  [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.ceil((p / 100) * xs.length) - 1)] ?? NaN;

async function firstChartMs(page: Page): Promise<number> {
  await page.goto('/');
  // Sign-in is a server action that redirects to /dashboard; wait for it so the session cookie lands.
  await Promise.all([
    page.waitForURL(/\/dashboard$/),
    page.getByRole('button', { name: /^Sign in as/i }).filter({ hasText: /acme/i }).click(),
  ]);
  const t0 = Date.now();
  await page.goto('/dashboard');
  // "Painted" = a chart canvas, or a KPI tile showing a number (not the "Loading chart…" placeholder).
  await page
    .locator('section[data-chart-id] canvas')
    .or(page.locator('section[data-kpi]').filter({ hasText: /\d/ }))
    .first()
    .waitFor({ timeout: 30_000 });
  return Date.now() - t0;
}

test('first chart painted: hit and miss', async ({ browser }) => {
  test.setTimeout(10 * 60_000);
  const hit: number[] = [];
  const miss: number[] = [];
  const ws = process.env.NOESIS_DEMO_WORKSPACE_ID;
  for (let i = 0; i < N; i += 1) {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    if (ws) {
      await svc.from('noesis_query_cache').delete().eq('workspace_id', ws);
      miss.push(await firstChartMs(page));
    }
    hit.push(await firstChartMs(page));
    await ctx.close();
  }
  for (const [name, xs] of [['hit', hit], ['miss', miss]] as const) {
    if (xs.length > 0) console.log(`PERF ${JSON.stringify({ scenario: name, n: xs.length, p50: pct(xs, 50), p95: pct(xs, 95) })}`);
  }
  if (process.env.PERF_ASSERT === '1') expect(pct(hit, 95)).toBeLessThan(1500);
});
