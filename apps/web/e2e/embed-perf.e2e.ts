import { expect as baseExpect, test, type Page } from '@playwright/test';
import { mkUser, newRunId, signIn } from './helpers';
import { cleanupEmbed, leftoverCount, mkWorkspace, seedDemoDashboard } from './embed-helpers';

/**
 * Embed performance: time from dashboard load until the first chart and all 6 charts render, plus the
 * per-request latency of POST /api/v1/query/chart, on cache hits and misses (docs/specs/embed-core.md
 * section 10, TechnicalArchitecture.md section 10: first chart < 1.5 s on a hit, < 4 s on a miss).
 *
 * PERF_N loads per scenario (default 15). Numbers are always printed as `PERF {...}` JSON lines.
 * Budgets are asserted only when PERF_ASSERT=1 and the base URL is not localhost (a local dev server
 * and a distant database make local numbers meaningless against the syd1 budget).
 */

const expect = baseExpect.configure({ timeout: 30_000 });

const runId = newRunId();
const slug = `e2e-${runId}-perf`;
const userIds: string[] = [];
const workspaceIds: string[] = [];
const N = Math.max(3, Number(process.env.PERF_N ?? 15) || 15);

test.afterAll(async () => {
  await cleanupEmbed(workspaceIds, userIds);
  expect(await leftoverCount(workspaceIds)).toBe(0);
});

interface Sample {
  firstMs: number;
  allMs: number;
  errors: number;
}
interface Req {
  clientMs: number;
  serverMs: number;
  cache: string;
  status: number;
}

const INSTALL = `
(() => {
  const w = window;
  w.__perf = { first: null, all: null, errors: 0 };
  const rendered = (card) => {
    const body = card.querySelector('[data-testid="chart-body"]');
    if (!body || body.querySelector('[data-state]')) return false;
    const t = card.getAttribute('data-chart-type');
    if (t === 'kpi') return !!body.querySelector('[role="group"]');
    if (t === 'table') return body.querySelectorAll('tbody tr').length > 0;
    return !!body.querySelector('[role="img"] canvas');
  };
  const tick = () => {
    const cards = [...document.querySelectorAll('[data-testid="chart-card"]')];
    const done = cards.filter(rendered).length;
    const errs = cards.filter((c) => c.querySelector('[data-state="error"]')).length;
    if (w.__perf.first === null && done >= 1) w.__perf.first = performance.now();
    // "all" = every chart settled (rendered, or showing an error); errors are reported separately.
    if (w.__perf.all === null && cards.length >= 6 && done + errs === cards.length) { w.__perf.all = performance.now(); w.__perf.errors = errs; return; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();
`;

function pct(xs: number[], p: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))] ?? NaN;
}
function stats(xs: number[]) {
  return { n: xs.length, p50: Math.round(pct(xs, 50)), p95: Math.round(pct(xs, 95)), max: Math.round(Math.max(...xs)) };
}

async function load(page: Page, url: string, reqs: Req[]): Promise<Sample> {
  await page.goto('about:blank');
  const mark = reqs.length;
  await page.goto(url);
  try {
    await page.waitForFunction(() => (window as unknown as { __perf: { all: number | null } }).__perf.all !== null, undefined, {
      timeout: 90_000,
      polling: 50,
    });
  } catch (e) {
    const states = await page.evaluate(() =>
      [...document.querySelectorAll('[data-testid="chart-card"]')].map((c) => {
        const st = c.querySelector('[data-state]');
        return `${c.getAttribute('data-chart-type')}:${st ? `${st.getAttribute('data-state')} ${(st.textContent ?? '').slice(0, 80)}` : 'content'}`;
      }),
    );
    throw new Error(`charts did not render: ${JSON.stringify(states)} url=${page.url().replace(/[0-9a-f-]{36}/g, '<id>')} cause=${String(e).slice(0, 80)}`);
  }
  const p = await page.evaluate(() => (window as unknown as { __perf: { first: number; all: number; errors: number } }).__perf);
  expect(reqs.length - mark).toBeGreaterThanOrEqual(6);
  return { firstMs: p.first ?? NaN, allMs: p.all, errors: p.errors };
}

test('dashboard load and /query/chart latency on cache hit and miss', async ({ page, baseURL }) => {
  test.setTimeout(20 * 60_000);
  const user = await mkUser(runId, 'perf');
  userIds.push(user.id);
  workspaceIds.push(await mkWorkspace(slug, `E2E ${runId} perf`, user.id));
  await signIn(page, user.email, `/app/${slug}/datasets`);
  await expect(page.getByTestId('datasets-page')).toBeVisible();

  // Miss scenario: dataset cache TTL 0 (every query runs against the database).
  const miss = await seedDemoDashboard(page, workspaceIds[0] as string, baseURL, 'miss', 0);
  // Hit scenario: default TTL; the first load primes the cache and is reported separately.
  const hit = await seedDemoDashboard(page, workspaceIds[0] as string, baseURL, 'hit', 600);

  await page.addInitScript(INSTALL); // runs on every later navigation
  const reqs: Req[] = [];
  const pending: Promise<void>[] = [];
  page.on('response', (res) => {
    if (!res.url().endsWith('/api/v1/query/chart') || res.request().method() !== 'POST') return;
    pending.push(
      (async () => {
        try {
          const t = res.request().timing();
          const body = (await res.json()) as { cache?: string; durationMs?: number };
          reqs.push({
            clientMs: t.responseEnd >= 0 ? t.responseEnd - Math.max(t.requestStart, 0) : NaN,
            serverMs: body.durationMs ?? NaN,
            cache: body.cache ?? '',
            status: res.status(),
          });
        } catch {
          /* navigation aborted */
        }
      })(),
    );
  });

  const view = (id: string) => `/app/${slug}/dashboards/${id}/view`;
  const missRuns: Sample[] = [];
  for (let i = 0; i < N; i += 1) missRuns.push(await load(page, view(miss.dashboardId), reqs));
  await Promise.all(pending);
  const missReqs = reqs.splice(0, reqs.length);

  const cold = await load(page, view(hit.dashboardId), reqs); // primes the cache: all misses
  await Promise.all(pending);
  const coldReqs = reqs.splice(0, reqs.length);
  const hitRuns: Sample[] = [];
  for (let i = 0; i < N; i += 1) hitRuns.push(await load(page, view(hit.dashboardId), reqs));
  await Promise.all(pending);
  const hitReqs = reqs.splice(0, reqs.length);

  const failedCards = (xs: Sample[]) => xs.reduce((n, r) => n + r.errors, 0);
  const summary = {
    base: new URL(baseURL ?? 'http://localhost:3000').origin,
    n: N,
    miss: {
      firstChartMs: stats(missRuns.map((r) => r.firstMs)),
      allChartsMs: stats(missRuns.map((r) => r.allMs)),
      queryChartClientMs: stats(missReqs.map((r) => r.clientMs).filter(Number.isFinite)),
      queryChartServerMs: stats(missReqs.map((r) => r.serverMs).filter(Number.isFinite)),
      cacheStatuses: [...new Set(missReqs.map((r) => r.cache))],
      chartsInErrorState: failedCards(missRuns),
      queryChartNon200: missReqs.filter((r) => r.status !== 200).length,
    },
    coldPrime: { firstChartMs: Math.round(cold.firstMs), allChartsMs: Math.round(cold.allMs), cacheStatuses: [...new Set(coldReqs.map((r) => r.cache))] },
    hit: {
      firstChartMs: stats(hitRuns.map((r) => r.firstMs)),
      allChartsMs: stats(hitRuns.map((r) => r.allMs)),
      queryChartClientMs: stats(hitReqs.map((r) => r.clientMs).filter(Number.isFinite)),
      queryChartServerMs: stats(hitReqs.map((r) => r.serverMs).filter(Number.isFinite)),
      cacheStatuses: [...new Set(hitReqs.map((r) => r.cache))],
      chartsInErrorState: failedCards(hitRuns),
      queryChartNon200: hitReqs.filter((r) => r.status !== 200).length,
    },
  };
  console.log(`PERF ${JSON.stringify(summary)}`);


  const isLocal = new URL(baseURL ?? 'http://localhost:3000').hostname === 'localhost';
  if (process.env.PERF_ASSERT === '1' && !isLocal) {
    expect(summary.miss.chartsInErrorState + summary.hit.chartsInErrorState, 'charts in error state').toBe(0);
    expect(summary.miss.cacheStatuses).toEqual(['miss']);
    expect(summary.hit.cacheStatuses).toEqual(['hit']);
    expect(summary.hit.firstChartMs.p95, 'first chart p95 on a hit').toBeLessThan(1500);
    expect(summary.miss.firstChartMs.p95, 'first chart p95 on a miss').toBeLessThan(4000);
  }
});
