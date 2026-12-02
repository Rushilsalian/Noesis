import { expect, test, type Page } from '@playwright/test';

const ROUTES = ['/', '/lineage', '/embed', '/atlas', '/about', '/contact'] as const;

function trackConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function internalLinks(page: Page): Promise<string[]> {
  const hrefs = await page.locator('a[href]').evaluateAll((as) =>
    as.map((a) => (a as HTMLAnchorElement).getAttribute('href') ?? ''),
  );
  const paths = new Set<string>();
  for (const h of hrefs) {
    if (h.startsWith('/') && !h.startsWith('//')) paths.add(h.split('#')[0] || '/');
  }
  return [...paths];
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`marketing (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const route of ROUTES) {
      test(`${route}: smoke and a11y`, async ({ page, request }) => {
        const errors = trackConsoleErrors(page);
        const res = await page.goto(route);
        expect(res?.status()).toBe(200);
        await expect(page).toHaveTitle(/Noesis/);
        await expect(page.locator('h1')).toHaveCount(1);

        // Landmarks.
        await expect(page.locator('header')).toHaveCount(1);
        await expect(page.locator('header nav').first()).toBeVisible();
        await expect(page.locator('main#main')).toHaveCount(1);
        await expect(page.locator('footer')).toHaveCount(1);
        expect(await page.locator('html').getAttribute('lang')).toBe('en');

        // Images have alt; links and buttons have accessible names.
        const noAlt = await page.locator('img:not([alt])').count();
        expect(noAlt).toBe(0);
        const unnamed = await page.locator('a[href], button').evaluateAll((els) =>
          els
            .filter((e) => {
              const text = (e.textContent ?? '').trim();
              const label = e.getAttribute('aria-label') ?? e.getAttribute('title') ?? '';
              const img = e.querySelector('img[alt]:not([alt=""])');
              return !text && !label.trim() && !img;
            })
            .map((e) => e.outerHTML.slice(0, 120)),
        );
        expect(unnamed).toEqual([]);

        // Heading order: never skip a level going down.
        const levels = await page
          .locator('h1, h2, h3, h4, h5, h6')
          .evaluateAll((hs) => hs.map((h) => Number(h.tagName[1])));
        expect(levels[0]).toBe(1);
        for (let i = 1; i < levels.length; i++) {
          expect(levels[i]! - levels[i - 1]!, `heading jump at index ${i}: ${levels.join(',')}`).toBeLessThanOrEqual(1);
        }

        // Skip link is the first tab stop, becomes visible, then the nav is next.
        await page.keyboard.press('Tab');
        const first = page.locator(':focus');
        await expect(first).toHaveAttribute('href', '#main');
        await expect(first).toBeVisible();
        const outline = await first.evaluate((e) => {
          const s = getComputedStyle(e);
          return { style: s.outlineStyle, width: parseFloat(s.outlineWidth), shadow: s.boxShadow };
        });
        expect(outline.style !== 'none' && outline.width > 0 || outline.shadow !== 'none').toBe(true);
        await page.keyboard.press('Tab');
        const second = await page.evaluate(() => !!document.activeElement?.closest('header'));
        expect(second).toBe(true);

        // Internal links resolve.
        for (const href of await internalLinks(page)) {
          const r = await request.get(href);
          expect(r.status(), `${route} -> ${href}`).toBeLessThan(400);
        }
        expect(errors).toEqual([]);
      });
    }
  });
}

test.describe('marketing at 360px', () => {
  test.use({ viewport: { width: 360, height: 740 } });
  for (const route of ROUTES) {
    test(`${route}: no horizontal overflow`, async ({ page }) => {
      const errors = trackConsoleErrors(page);
      await page.goto(route);
      await expect(page.locator('h1')).toBeVisible();
      const { sw, cw } = await page.evaluate(() => ({
        sw: document.documentElement.scrollWidth,
        cw: document.documentElement.clientWidth,
      }));
      expect(sw).toBeLessThanOrEqual(cw);
      expect(errors).toEqual([]);
    });
  }
});

test('/lineage CTA opens the viewer', async ({ page }) => {
  await page.goto('/lineage');
  await page.getByRole('link', { name: /open a lineage file/i }).first().click();
  await expect(page).toHaveURL(/\/lineage\/view$/);
  await expect(page.getByRole('heading', { name: 'Lineage viewer' })).toBeVisible();
});

test('/contact shows exactly one contact method', async ({ page }) => {
  await page.goto('/contact');
  const methods = page.locator('main a[href^="mailto:"], main a[href^="http"]');
  await expect(methods).toHaveCount(1);
});

test('robots.txt and sitemap.xml respond', async ({ request }) => {
  const robots = await request.get('/robots.txt');
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toMatch(/User-Agent:\s*\*/i);

  const sm = await request.get('/sitemap.xml');
  expect(sm.status()).toBe(200);
  const xml = await sm.text();
  expect(xml).toContain('<urlset');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
  for (const p of ['/', '/lineage', '/embed', '/atlas', '/about', '/contact', '/lineage/view']) {
    expect(locs).toContain(p);
  }
});
