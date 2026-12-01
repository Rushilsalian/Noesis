/**
 * Performance bench for the lineage viewer (spec section 9). Local only.
 *
 *   pnpm -F @noesis/lineage-viewer build:standalone      # production (vite) build -> dist/viewer.html
 *   node packages/lineage-viewer/bench/run.ts [--runs 5] [--rate 4] [--budget-ms 3000]
 *
 * Opens the production standalone viewer from file:// with the seeded 2,000-node / 4,000-edge graph
 * injected, under CDP CPU throttling, and measures performance.measure('lineage:open' ->
 * 'lineage:interactive') (layout applied + first painted frame). Also records, informationally,
 * a single-cluster expand and the fully expanded layout. Exits 1 if the median exceeds the budget.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { generateGraph, BENCH_EDGES, BENCH_NODES, BENCH_SCHEMAS } from './generate.ts';

const repoRoot = resolve(import.meta.dirname, '..', '..', '..');
const require = createRequire(join(repoRoot, 'apps', 'web', 'package.json'));
const { chromium } = require('@playwright/test') as typeof import('@playwright/test');

const arg = (name: string, fallback: number): number => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
};
const RUNS = arg('runs', 5);
const RATE = arg('rate', 4);
const BUDGET_MS = arg('budget-ms', 3000);
const PLACEHOLDER = '<script id="noesis-lineage-data" type="application/json"></script>';

const escapeForScript = (json: string): string =>
  json
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(new RegExp('\u2028', 'g'), '\\u2028')
    .replace(new RegExp('\u2029', 'g'), '\\u2029');

const quantile = (xs: number[], q: number): number => {
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return (s[lo] as number) + ((s[hi] as number) - (s[lo] as number)) * (pos - lo);
};
const round = (n: number): number => Math.round(n);

async function main(): Promise<void> {
  const viewer = readFileSync(
    join(repoRoot, 'packages', 'lineage-viewer', 'dist', 'viewer.html'),
    'utf8',
  );
  if (viewer.split(PLACEHOLDER).length !== 2)
    throw new Error('dist/viewer.html has no data placeholder; rebuild it');
  const graph = generateGraph(1);
  const dir = mkdtempSync(join(tmpdir(), 'noesis-lineage-bench-'));
  const file = join(dir, 'bench.html');
  const payload = escapeForScript(JSON.stringify(graph));
  writeFileSync(
    file,
    viewer.replace(
      PLACEHOLDER,
      () => `<script id="noesis-lineage-data" type="application/json">${payload}</script>`,
    ),
  );
  const url = pathToFileURL(file).href;

  const browser = await chromium.launch();
  const openToInteractive: number[] = [];
  const clusterExpand: number[] = [];
  const nodeClick: number[] = [];
  const expandAll: number[] = [];
  try {
    for (let run = 0; run < RUNS; run++) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
      await page.goto(url);
      await page.waitForFunction(
        () => performance.getEntriesByName('lineage:interactive').length > 0,
        undefined,
        {
          timeout: 120_000,
        },
      );
      const ms = await page.evaluate(() => {
        const open = performance.getEntriesByName('lineage:open')[0];
        const done = performance.getEntriesByName('lineage:interactive')[0];
        if (!open || !done) return -1;
        return performance.measure(
          'lineage:open->interactive',
          'lineage:open',
          'lineage:interactive',
        ).duration;
      });
      openToInteractive.push(ms);

      // Click latency (separate from the open budget): click -> `lineage:click-ready` (layout applied
      // and a frame painted). First an expand click on a schema cluster, then an object node click.
      const clickReady = async (act: () => Promise<void>): Promise<number> => {
        await page.evaluate(() => performance.clearMarks('lineage:click-ready'));
        const t0 = await page.evaluate(() => performance.now());
        await act();
        await page.waitForFunction(
          () => performance.getEntriesByName('lineage:click-ready').length > 0,
          undefined,
          { timeout: 120_000 },
        );
        return await page.evaluate(
          (start) =>
            (performance.getEntriesByName('lineage:click-ready')[0]?.startTime ?? NaN) - start,
          t0,
        );
      };
      clusterExpand.push(
        await clickReady(() =>
          page
            .getByRole('button', { name: /^Expand schema / })
            .first()
            .click(),
        ),
      );
      await page.waitForSelector('.react-flow__node-object', { timeout: 120_000 });
      nodeClick.push(
        await clickReady(() =>
          page.locator('.react-flow__node-object').first().dispatchEvent('click'),
        ),
      );

      // Informational 2: expand every cluster, wait until all objects are shown.
      const t2 = await page.evaluate(() => performance.now());
      await page.getByRole('button', { name: 'Expand all' }).click();
      // The stats text updates before the layout is painted; wait for the object nodes themselves
      // (onlyRenderVisibleElements renders the ones in the viewport, well over 1,000 here).
      await page.waitForFunction(
        (n) =>
          document.body.innerText.includes(
            `${n.toLocaleString('en-US')} of ${n.toLocaleString('en-US')} objects shown`,
          ) && document.querySelectorAll('.react-flow__node-object').length > 1000,
        BENCH_NODES,
        { timeout: 300_000, polling: 100 },
      );
      await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
      expandAll.push((await page.evaluate(() => performance.now())) - t2);
      await context.close();
    }
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }

  const summary = (xs: number[]) => ({
    runs: xs.map(round),
    min: round(Math.min(...xs)),
    median: round(quantile(xs, 0.5)),
    p95: round(quantile(xs, 0.95)),
    max: round(Math.max(...xs)),
  });
  const result = {
    graph: { nodes: BENCH_NODES, edges: BENCH_EDGES, schemas: BENCH_SCHEMAS },
    cpuThrottle: `${RATE}x (CDP Emulation.setCPUThrottlingRate)`,
    budgetMs: BUDGET_MS,
    openToInteractiveMs: summary(openToInteractive),
    clusterExpandClickToReadyMs: summary(clusterExpand),
    nodeClickToReadyMs: summary(nodeClick),
    fullyExpandedLayoutMs: summary(expandAll),
    pass: quantile(openToInteractive, 0.5) < BUDGET_MS && openToInteractive.every((x) => x >= 0),
  };
  console.log(JSON.stringify(result, null, 2));
  if (!result.pass) process.exit(1);
}

await main();
