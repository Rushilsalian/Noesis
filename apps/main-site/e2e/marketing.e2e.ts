import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const GUIDE_ROUTES = readdirSync(join(__dirname, '../content/guides')).map((f) => `/guides/${f.replace(/\.mdx$/, '')}`);

const ROUTES = [
  '/',
  '/products',
  '/lab',
  '/products/lineage',
  '/products/embed',
  '/products/gitql',
  '/products/atlas',
  '/products/terra',
  '/products/patchwire',
  '/products/tandem',
  '/products/nook',
  '/families/data',
  '/families/geo',
  '/families/developer-ai',
  '/families/cloud',
  '/pricing',
  '/about',
  '/open-source',
  '/guides',
  ...GUIDE_ROUTES,
  '/case-study',
  '/changelog',
  '/media',
  '/contact',
  '/legal/terms',
  '/legal/privacy',
  '/legal/acceptable-use',
  '/legal/atlas-data',
];

const OLD_REDIRECTS = [
  ['/lineage', '/products/lineage'],
  ['/embed', '/products/embed'],
  ['/atlas', '/products/atlas'],
  ['/gitql', '/products/gitql'],
] as const;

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
    test.beforeEach(({ page }) => page.addInitScript((s) => localStorage.setItem('noesis-theme', s), scheme));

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

for (const width of [375, 768, 1440] as const) {
  test.describe(`responsive at ${width}px`, () => {
    test.use({ viewport: { width, height: 840 } });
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
}

test('is dark by default, and a light choice persists', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await page.getByRole('button', { name: 'Use light theme' }).click();
  await expect(page.locator('html')).toHaveClass(/\blight\b/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/\blight\b/);
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
  await expect(page.getByRole('button', { name: 'Use dark theme' })).toBeVisible();
});

test('301 redirects preserve all legacy marketing URLs', async ({ request }) => {
  for (const [oldPath, newPath] of OLD_REDIRECTS) {
    const res = await request.get(oldPath, { maxRedirects: 0 });
    expect(res.status(), `${oldPath} status`).toBe(301);
    const loc = res.headers()['location'];
    expect(loc).toBeTruthy();
    expect(new URL(loc!, 'https://www.usenoesis.dev').pathname).toBe(newPath);
  }
});

test('/play and /playnoesis redirect to PlayNoesis', async ({ request }) => {
  for (const [path, target] of [
    ['/play', '/'],
    ['/playnoesis', '/'],
    ['/play/lineage', '/lineage'],
    ['/playnoesis/embed', '/embed'],
  ] as const) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(307);
    expect(new URL(res.headers()['location']!).href).toBe(`https://play.usenoesis.dev${target}`);
  }
});

test('keyboard mega-menu opens and closes with Escape', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Products' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  const region = page.getByRole('region', { name: 'Products and Noesis Lab' });
  await expect(region).toBeVisible();
  await expect(region.getByRole('link', { name: /GitQL/ })).toBeVisible();
  await expect(region.getByRole('link', { name: /Patchwire/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(trigger).toBeFocused();
});

test('/products shows the three core products, with Lab projects apart', async ({ page }) => {
  await page.goto('/products');
  const core = page.locator('section#core');
  for (const name of ['Lineage', 'Embed', 'GitQL']) {
    await expect(core.getByRole('link', { name: new RegExp(`Explore ${name}`) })).toBeVisible();
  }
  await expect(core.getByRole('link', { name: /Atlas|Terra|Nook|Patchwire|Tandem/ })).toHaveCount(0);
  const lab = page.locator('section#lab');
  for (const name of ['Atlas', 'Terra', 'Nook', 'Patchwire', 'Tandem']) {
    await expect(lab.getByRole('link', { name: new RegExp(name) })).toBeVisible();
  }
});

test('Lab product pages say they are in R&D', async ({ page }) => {
  await page.goto('/products/atlas');
  await expect(page.getByRole('complementary', { name: /Atlas is in Noesis Lab/ })).toContainText('Research preview');
  await expect(page.getByText('Not for production use.')).toBeVisible();
});

test('e2e flow: home -> product -> waitlist submission', async ({ page }) => {
  await page.route('**/api/waitlist', async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    expect(body.productSlug).toBe('gitql');
    expect(body.email).toBe('partner@example.com');
    expect(body.consent).toBe(true);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, alreadyJoined: false }),
    });
  });

  await page.goto('/');
  await page.getByRole('link', { name: /Explore GitQL/i }).first().click();
  await expect(page).toHaveURL(/\/products\/gitql$/);
  await page.getByLabel(/Work or personal email/i).fill('partner@example.com');
  await page.getByLabel(/Email me about/i).check();
  await page.getByRole('button', { name: /Join GitQL beta/i }).click();
  await expect(page.getByText(/You are on the GitQL beta list/i)).toBeVisible();
});

test('/contact shows exactly one contact method', async ({ page }) => {
  await page.goto('/contact');
  // One contact method (form, else email, else GitHub issues). The Gravatar profile link is not a contact method.
  const methods = page.locator('main a[href^="mailto:"], main a[href^="http"]:not([href*="gravatar.com"])');
  await expect(methods).toHaveCount(1);
});

test('robots.txt and sitemap.xml respond with all registry routes', async ({ request }) => {
  const robots = await request.get('/robots.txt');
  expect(robots.status()).toBe(200);
  const robotsText = await robots.text();
  expect(robotsText).toMatch(/User-Agent:\s*\*/i);
  expect(robotsText).toMatch(/Disallow:\s*\/|Sitemap:/i);

  const sm = await request.get('/sitemap.xml');
  expect(sm.status()).toBe(200);
  const xml = await sm.text();
  expect(xml).toContain('<urlset');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
  expect([...locs].sort()).toEqual([...ROUTES].sort());
});
