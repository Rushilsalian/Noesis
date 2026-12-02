import { expect, test, type Page } from './pw';

/**
 * Acme vs Globex see different KPI values on the same dashboard (React page and web component page).
 * Skipped unless NOESIS_NEXTJS_HOST_URL (deployed or local examples/nextjs-host, fully configured) is set.
 * Run: pnpm -F web exec playwright test --config ../../examples/nextjs-host/e2e/playwright.config.ts
 */
const host = process.env.NOESIS_NEXTJS_HOST_URL ?? '';
test.skip(host === '', 'set NOESIS_NEXTJS_HOST_URL');
test.use({ baseURL: host || undefined });


async function kpi(page: Page, tenant: RegExp, path: string): Promise<string> {
  await page.goto('/');
  await page.getByRole('button', { name: tenant }).click();
  await page.goto(path);
  const el = page.locator('section[data-kpi]').first();
  await expect(el).toBeVisible({ timeout: 30_000 });
  await expect(el).toContainText(/\d/);
  return (await el.innerText()).replace(/\s+/g, ' ').trim();
}

for (const path of ['/dashboard', '/web-component']) {
  test(`${path}: Acme and Globex KPIs differ, and no API key reaches the browser`, async ({ page }) => {
    const leaked: string[] = [];
    page.on('request', (r) => {
      if (/Bearer nk_/.test(r.headers()['authorization'] ?? '')) leaked.push(r.url());
    });
    const acme = await kpi(page, /acme/i, path);
    const globex = await kpi(page, /globex/i, path);
    expect(acme).not.toBe(globex);
    expect(leaked).toEqual([]);
    expect(await page.content()).not.toMatch(/nk_[A-Za-z0-9]{43}/);
  });
}
