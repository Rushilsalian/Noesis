/**
 * Performance bench for the lineage viewer. Local only.
 *
 *   pnpm -F @noesis/lineage-viewer build:standalone      # production (vite) build -> dist/viewer.html
 *   node packages/lineage-viewer/bench/run.ts [--spec small|large] [--runs 5] [--rate 4] [--shots dir]
 *
 * Opens the production standalone viewer from file:// with a seeded graph injected, under CDP CPU
 * throttling (default 4x), and takes the median of the runs.
 *
 * small (2,000 nodes / 4,000 edges / 12 schemas, lineage.md budget): open -> interactive < 3 s.
 * large (20,000 nodes / 60,000 edges / 40 schemas, lineage-platform.md M9 budget):
 *   open -> interactive overview < 4 s, pan/zoom >= 45 fps, 500-node schema opened in detail < 1.2 s,
 *   main-thread JS heap < 600 MB. Also reports (informational) a warm reload that hits the layout cache.
 * Exits 1 if a budget is missed (the numbers are printed either way).
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from '@playwright/test';
import { LARGE_SPEC, SMALL_SPEC, generateGraph } from './generate.ts';

const repoRoot = resolve(import.meta.dirname, '..', '..', '..');
const require = createRequire(join(repoRoot, 'apps', 'web', 'package.json'));
const { chromium } = require('@playwright/test') as typeof import('@playwright/test');

const argv = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const SPEC_NAME = argv('spec') === 'large' ? 'large' : 'small';
const SPEC = SPEC_NAME === 'large' ? LARGE_SPEC : SMALL_SPEC;
const RUNS = Number(argv('runs') ?? 5);
const RATE = Number(argv('rate') ?? 4);
const SHOTS = argv('shots');
const PLACEHOLDER = '<script id="noesis-lineage-data" type="application/json"></script>';

const escapeForScript = (json: string): string =>
  json
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(new RegExp(' ', 'g'), '\\u2028')
    .replace(new RegExp(' ', 'g'), '\\u2029');

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
};
const round = (n: number, d = 0): number => Math.round(n * 10 ** d) / 10 ** d;
const summary = (xs: number[], d = 0) => ({
  runs: xs.map((x) => round(x, d)),
  median: round(median(xs), d),
  min: round(Math.min(...xs), d),
  max: round(Math.max(...xs), d),
});

async function openToInteractive(page: Page): Promise<number> {
  await page.waitForFunction(() => performance.getEntriesByName('lineage:interactive').length > 0, undefined, {
    timeout: 300_000,
  });
  return page.evaluate(
    () => performance.measure('o->i', 'lineage:open', 'lineage:interactive').duration,
  );
}

async function heapMb(page: Page, cdp: Awaited<ReturnType<ReturnType<Page['context']>['newCDPSession']>>): Promise<number> {
  await cdp.send('HeapProfiler.collectGarbage');
  const usage = (await cdp.send('Runtime.getHeapUsage')) as { usedSize: number };
  return usage.usedSize / 1048576;
}

/** Drags and zooms the overview for a few seconds and returns frames per second (requestAnimationFrame). */
async function panZoomFps(page: Page): Promise<number> {
  const box = await page.getByRole('group', { name: /^Overview map/ }).boundingBox();
  if (!box) throw new Error('overview not found');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.evaluate(() => {
    const w = window as unknown as { __f: { n: number; on: boolean } };
    w.__f = { n: 0, on: true };
    const tick = (): void => {
      if (!w.__f.on) return;
      w.__f.n++;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const t0 = Date.now();
  await page.mouse.move(cx, cy);
  let step = 0;
  while (Date.now() - t0 < 4000) {
    await page.mouse.down();
    for (let i = 0; i < 12; i++) {
      step++;
      await page.mouse.move(cx + Math.cos(step / 5) * 160, cy + Math.sin(step / 5) * 120);
    }
    await page.mouse.up();
    await page.mouse.wheel(0, step % 2 === 0 ? -200 : 200);
  }
  const ms = Date.now() - t0;
  const frames = await page.evaluate(() => {
    const w = window as unknown as { __f: { n: number; on: boolean } };
    w.__f.on = false;
    return w.__f.n;
  });
  return (frames / ms) * 1000;
}

async function main(): Promise<void> {
  const viewer = readFileSync(join(repoRoot, 'packages', 'lineage-viewer', 'dist', 'viewer.html'), 'utf8');
  if (viewer.split(PLACEHOLDER).length !== 2) throw new Error('dist/viewer.html has no data placeholder; rebuild it');
  const graph = generateGraph(1, SPEC);
  const dir = mkdtempSync(join(tmpdir(), 'noesis-lineage-bench-'));
  const file = join(dir, 'bench.html');
  const payload = escapeForScript(JSON.stringify(graph));
  writeFileSync(file, viewer.replace(PLACEHOLDER, () => `<script id="noesis-lineage-data" type="application/json">${payload}</script>`));
  const url = pathToFileURL(file).href;
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });

  const browser = await chromium.launch({ args: ['--enable-precise-memory-info'] });
  const open: number[] = [];
  const fps: number[] = [];
  const detail: number[] = [];
  const heapOverview: number[] = [];
  const heapDetail: number[] = [];
  const warm: number[] = [];
  const refine: number[] = [];
  try {
    for (let run = 0; run < RUNS; run++) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
      await page.goto(url);
      open.push(await openToInteractive(page));
      if (SPEC_NAME === 'small') {
        await context.close();
        continue;
      }
      if (SHOTS && run === 0) await page.screenshot({ path: join(SHOTS, 'overview.png') });
      // ForceAtlas2 keeps refining the schemas in the background; pan/zoom is measured once it is done
      // (the refinement time is reported on its own).
      const r0 = Date.now();
      await page.waitForFunction(() => !document.body.innerText.includes('Refining layout'), undefined, {
        timeout: 900_000,
        polling: 500,
      });
      refine.push(Date.now() - r0);
      // 500-node schema opened in detail, measured from a freshly opened overview: click -> laid out and painted.
      await page.evaluate(() => performance.clearMarks('lineage:click-ready'));
      await page.getByRole('button', { name: /^Schemas \(/ }).click();
      const t0 = await page.evaluate(() => performance.now());
      await page.getByRole('button', { name: /^Open s01 / }).click();
      await page.waitForFunction(() => performance.getEntriesByName('lineage:click-ready').length > 0, undefined, {
        timeout: 300_000,
      });
      detail.push(
        await page.evaluate((start) => (performance.getEntriesByName('lineage:click-ready')[0]?.startTime ?? NaN) - start, t0),
      );
      await page.waitForSelector('.react-flow__node-object');
      if (SHOTS && run === 0) await page.screenshot({ path: join(SHOTS, 'detail.png') });
      heapDetail.push(await heapMb(page, cdp));
      // Back to the overview for the pan/zoom measurement.
      await page.getByRole('button', { name: 'Back to overview' }).click();
      await page.getByRole('group', { name: /^Overview map/ }).waitFor();
      await page.waitForTimeout(1500);

      fps.push(await panZoomFps(page));
      heapOverview.push(await heapMb(page, cdp));

      // Warm reload in the same profile: layouts come from IndexedDB (informational).
      await page.reload();
      warm.push(await openToInteractive(page));
      await context.close();
    }
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }

  const viewerBytes = Buffer.byteLength(viewer);
  const result =
    SPEC_NAME === 'small'
      ? {
          graph: SPEC,
          cpuThrottle: `${RATE}x`,
          budgetMs: 3000,
          openToInteractiveMs: summary(open),
          pass: median(open) < 3000,
        }
      : {
          graph: SPEC,
          cpuThrottle: `${RATE}x (CDP Emulation.setCPUThrottlingRate)`,
          viewerHtmlBytes: viewerBytes,
          openToInteractiveOverviewMs: { budget: 4000, ...summary(open) },
          panZoomFps: { budget: 45, ...summary(fps, 1) },
          open500NodeSchemaDetailMs: { budget: 1200, ...summary(detail) },
          heapMbOverview: { budget: 600, ...summary(heapOverview) },
          heapMbAfterDetail: { budget: 600, ...summary(heapDetail) },
          refinementAfterInteractiveMs: summary(refine),
          warmReloadOpenToInteractiveMs: summary(warm),
          pass:
            median(open) < 4000 &&
            median(fps) >= 45 &&
            median(detail) < 1200 &&
            Math.max(median(heapOverview), median(heapDetail)) < 600,
        };
  console.log(JSON.stringify(result, null, 2));
  if (!result.pass) process.exit(1);
}

await main();
