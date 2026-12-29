import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';

/**
 * "Ask Noesis" P2 (docs/specs/site-assistant.md sections 6-8): self-hosted model, worker, semantic path,
 * fallbacks, cache headers, privacy. Needs a flag-ON build (NEXT_PUBLIC_ASSISTANT=1) with the model fetched
 * (`pnpm -F main-site fetch:assistant`); without the flag the tests skip with a message.
 */

const LAUNCHER = 'Ask Noesis (automated assistant)';
const launcher = (page: Page): Locator => page.getByRole('button', { name: LAUNCHER });
const dialog = (page: Page): Locator => page.getByRole('dialog', { name: 'Ask Noesis' });
const input = (page: Page): Locator => page.getByLabel('Ask a question about Noesis');
const basic = (page: Page): Locator => dialog(page).getByText(/^Basic search/);
const sources = (page: Page): Locator => dialog(page).getByRole('link', { name: /^Source:/ });

// Only hosts the site already loads on every page (GTM/GA); anything else is a bug.
const PRE_EXISTING_HOSTS = new Set([
  'www.googletagmanager.com',
  'www.google-analytics.com',
  'region1.google-analytics.com',
  'analytics.google.com',
  'stats.g.doubleclick.net',
]);

// BM25 finds nothing for this phrasing (held-out eval); the semantic model maps it to the Indian number formatting chunk.
const SEMANTIC_ONLY = 'can revenue figures show in lakhs and crores';
const SEMANTIC_TARGET = '/products/embed#feature-indian-number-formatting';
// BM25 answers this on its own.
const BM25_OK = 'does lineage upload my data';

async function visit(page: Page, route = '/'): Promise<void> {
  await page.goto(route);
  const mounted = await launcher(page)
    .waitFor({ state: 'visible', timeout: 8_000 })
    .then(() => true)
    .catch(() => false);
  test.skip(!mounted, 'Widget not mounted: build with NEXT_PUBLIC_ASSISTANT=1 to run the assistant e2e.');
}

async function open(page: Page): Promise<void> {
  await page.keyboard.press('Alt+/');
  await expect(dialog(page)).toBeVisible();
}

async function ask(page: Page, q: string): Promise<void> {
  await input(page).fill(q);
  await input(page).press('Enter');
}

/** Records every request (page and workers) from now on. */
function record(context: BrowserContext): { url: string; body: string }[] {
  const all: { url: string; body: string }[] = [];
  context.on('request', (r) => all.push({ url: r.url(), body: r.postData() ?? '' }));
  return all;
}

const assetPaths = (all: { url: string }[]): string[] => all.map((r) => new URL(r.url).pathname).filter((p) => p.startsWith('/assistant/'));

for (const env of [
  { name: 'desktop light', viewport: { width: 1280, height: 800 }, colorScheme: 'light' as const },
  { name: 'desktop dark', viewport: { width: 1280, height: 800 }, colorScheme: 'dark' as const },
  { name: '360px light', viewport: { width: 360, height: 740 }, colorScheme: 'light' as const },
  { name: '360px dark', viewport: { width: 360, height: 740 }, colorScheme: 'dark' as const },
]) {
  test.describe(`semantic path, ${env.name}`, () => {
    test.use({ viewport: env.viewport, colorScheme: env.colorScheme });

    test('loads the model from this origin only, answers semantically, no "Basic search", nothing typed leaves the page', async ({ page, context, baseURL }) => {
      const origin = new URL(baseURL as string).origin;
      const all = record(context);
      await context.route((u) => u.origin !== origin, (route) => route.abort());

      await visit(page);
      await page.waitForLoadState('networkidle');
      expect(assetPaths(all), 'no /assistant/* request before open').toEqual([]);

      await open(page);
      const sentinel = 'zxqv9sentinel';
      // A nonsense token wrecks an embedding, so the unique sentinel gets its own query; the semantic check uses a clean one.
      await ask(page, `${sentinel} quasar mortgage`);
      await expect(dialog(page).getByRole('status').filter({ hasText: /No match|answer/ })).toHaveCount(1);
      await ask(page, SEMANTIC_ONLY);

      let tries = 0;
      // Model ready: the semantic-only question is answered from the Indian number formatting section.
      await expect
        .poll(
          async () => {
            // Same trimmed text is not re-run by the panel, so vary it until the worker has the model.
            tries += 1;
            await ask(page, `${SEMANTIC_ONLY}${' ?'.repeat(tries)}`);
            await page.waitForTimeout(1200); // let the debounce and the worker reply settle before reading
            const hrefs = await sources(page).evaluateAll((els) => els.map((e) => e.getAttribute('href')));
            return hrefs.includes(SEMANTIC_TARGET);
          },
          { timeout: 45_000, intervals: [250] },
        )
        .toBe(true);
      await expect(basic(page)).toHaveCount(0);

      const paths = assetPaths(all);
      expect(paths).toContain('/assistant/index.json');
      expect(paths.some((p) => /^\/assistant\/[0-9a-f]{8}\/models\/.+\.onnx$/.test(p)), 'model file requested').toBe(true);
      expect(paths.some((p) => /^\/assistant\/[0-9a-f]{8}\/ort\/.+\.wasm$/.test(p)), 'ort wasm requested').toBe(true);
      for (const p of paths) expect(p, 'only index.json, models/ and ort/').toMatch(/^\/assistant\/(index\.json|[0-9a-f]{8}\/(models|ort)\/.+)$/);

      const hosts = all.map((r) => new URL(r.url)).filter((u) => u.origin !== origin && /^https?:$/.test(u.protocol));
      expect(hosts.map((u) => u.hostname).filter((h) => !PRE_EXISTING_HOSTS.has(h)), 'requests to unexpected hosts').toEqual([]);
      for (const r of all) {
        for (const n of [sentinel, 'quasar', encodeURIComponent(SEMANTIC_ONLY), 'lakhs']) {
          expect(r.url.toLowerCase(), `URL ${r.url}`).not.toContain(n.toLowerCase());
          expect(r.body.toLowerCase(), `body of ${r.url}`).not.toContain(n.toLowerCase());
        }
      }
      const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
      expect(stored).not.toContain(sentinel);
    });
  });
}

test.describe('fallbacks keep answering and say "Basic search"', () => {
  test('no WebAssembly: Basic search shown, answers work, no model download', async ({ page, context }) => {
    const all = record(context);
    await page.addInitScript(() => {
      delete (window as unknown as { WebAssembly?: unknown }).WebAssembly;
    });
    await visit(page);
    await open(page);
    await ask(page, BM25_OK);
    await expect(sources(page).first()).toBeVisible();
    await expect(basic(page)).toBeVisible();
    expect(assetPaths(all).filter((p) => /\/(models|ort)\//.test(p))).toEqual([]);
  });

  test('ORT files blocked: Basic search shown, answers still work', async ({ page }) => {
    await page.route('**/assistant/*/ort/**', (route) => route.abort());
    await visit(page);
    await open(page);
    await ask(page, BM25_OK);
    await expect(sources(page).first()).toBeVisible();
    await expect(basic(page)).toBeVisible({ timeout: 30_000 });
    await ask(page, BM25_OK);
    await expect(sources(page).first()).toBeVisible();
  });

  test('model file blocked: Basic search shown, answers still work', async ({ page }) => {
    await page.route('**/assistant/*/models/**', (route) => route.abort());
    await visit(page);
    await open(page);
    await ask(page, BM25_OK);
    await expect(sources(page).first()).toBeVisible();
    await expect(basic(page)).toBeVisible({ timeout: 30_000 });
  });

  test('no Worker: main-thread BM25 answers, Basic search shown, no model download', async ({ page, context }) => {
    const all = record(context);
    await page.addInitScript(() => {
      delete (window as unknown as { Worker?: unknown }).Worker;
    });
    await visit(page);
    await open(page);
    await ask(page, BM25_OK);
    await expect(sources(page).first()).toBeVisible();
    await expect(basic(page)).toBeVisible();
    expect(assetPaths(all).filter((p) => /\/(models|ort)\//.test(p))).toEqual([]);
  });

  test('360px: no WebAssembly still answers inside the sheet', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.addInitScript(() => {
      delete (window as unknown as { WebAssembly?: unknown }).WebAssembly;
    });
    await visit(page);
    await launcher(page).click();
    await expect(dialog(page)).toBeVisible();
    await ask(page, BM25_OK);
    await expect(sources(page).first()).toBeVisible();
    await expect(basic(page)).toBeVisible();
  });
});

test.describe('stale answer while the model loads (regression)', () => {
  test('a question asked right after open is re-answered semantically once the model is ready', async ({ page }) => {
    await visit(page);
    await open(page);
    await ask(page, SEMANTIC_ONLY);
    await page.waitForTimeout(8000); // model is ready well before this on localhost
    await expect(sources(page).first()).toHaveAttribute('href', SEMANTIC_TARGET, { timeout: 3000 });
  });
});

test.describe('superseded queries', () => {
  test('typing fast shows only the answer for the last query', async ({ page }) => {
    await visit(page);
    await open(page);
    await input(page).pressSequentially('does lineage upload my data', { delay: 15 });
    await input(page).press('Control+A');
    await input(page).pressSequentially('which databases does gitql support', { delay: 15 });
    await input(page).press('Enter');
    await expect(sources(page).first()).toHaveAttribute('href', /\/products\/gitql/);
    // Let any stale worker reply arrive; it must not replace the visible answer.
    await page.waitForTimeout(2500);
    await expect(sources(page).first()).toHaveAttribute('href', /\/products\/gitql/);
    await expect(dialog(page).getByText(/No\. Lineage scans|uploads nothing/)).toHaveCount(0);
    await expect(dialog(page).getByRole('status').filter({ hasText: /answer|No match/ })).toHaveCount(1);
  });
});

test.describe('caching headers', () => {
  test('model and ORT are immutable; index.json always revalidates', async ({ page, request }) => {
    await visit(page);
    await open(page);
    const index = await request.get('/assistant/index.json');
    expect(index.status()).toBe(200);
    expect(index.headers()['cache-control']).toMatch(/max-age=0/);
    expect(index.headers()['cache-control']).toMatch(/must-revalidate/);
    const parsed = (await index.json()) as { model: { assetVersion: string } };
    const v = parsed.model.assetVersion;
    const onnx = await request.get(`/assistant/${v}/models/Xenova/all-MiniLM-L6-v2/onnx/model_quantized.onnx`, { headers: { Range: 'bytes=0-15' } });
    expect([200, 206]).toContain(onnx.status());
    expect(onnx.headers()['cache-control']).toMatch(/immutable/);
    expect(onnx.headers()['cache-control']).toMatch(/max-age=31536000/);
    const wasm = await request.get(`/assistant/${v}/ort/ort-wasm-simd-threaded.wasm`, { headers: { Range: 'bytes=0-15' } });
    expect([200, 206]).toContain(wasm.status());
    expect(wasm.headers()['cache-control']).toMatch(/immutable/);
  });
});
