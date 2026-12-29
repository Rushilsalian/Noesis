import { expect, test, type Page } from '@playwright/test';

const seed = (page: Page, keys: readonly string[]) =>
  page.addInitScript((all) => {
    localStorage.setItem('playnoesis-progress-v1', JSON.stringify(Object.fromEntries(all.map((k) => [k, { best: 90, max: 100, stars: 3, completedAt: '2026-01-01T00:00:00Z' }]))));
  }, keys);
const ALL = ['lineage:install', 'lineage:kirana-mart', 'lineage:citycare-billing', 'embed:install', 'embed:clinicflow', 'embed:schooldesk'];

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Every node or slot is big enough to tap, and its text big enough to read. */
async function expectPlayable(page: Page, board: string) {
  const sizes = await page.getByRole('group', { name: board }).evaluate((svg) => ({
    taps: [...svg.querySelectorAll('[role=button] > rect:last-of-type, [role=button] > rect.pn-frame')].map((r) => r.parentElement!.getBoundingClientRect().height),
    text: Math.min(...[...svg.querySelectorAll('text')].map((t) => parseFloat(getComputedStyle(t).fontSize) * (svg as SVGSVGElement).getScreenCTM()!.a)),
  }));
  expect(sizes.taps.length).toBeGreaterThan(0);
  expect(Math.min(...sizes.taps)).toBeGreaterThan(36);
  expect(sizes.text).toBeGreaterThan(7.5);
}

for (const width of [320, 390]) {
  test(`no page scrolls sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 });
    await seed(page, ALL);
    for (const path of ['/', '/lineage', '/embed', '/lineage/install', '/embed/install', '/lineage/finledger-core', '/embed/shiplog']) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await overflow(page), path).toBe(0);
    }
  });
}

test('the theme switch works and is remembered', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByRole('button', { name: 'Use light theme' }).click();
  await expect(page.locator('html')).toHaveClass(/light/);
  await page.goto('/lineage/install');
  await expect(page.locator('html')).toHaveClass(/light/);
  await expect(page.getByRole('button', { name: 'Use dark theme' })).toBeVisible();
});

test('the boards are readable and tappable on a phone', async ({ page }) => {
  await seed(page, ALL);
  await page.goto('/lineage/kirana-mart');
  await page.getByRole('button', { name: /accept mission/i }).click();
  await page.getByRole('textbox').fill('grant view definition to report_reader');
  await page.getByRole('textbox').press('Enter');
  await page.getByRole('button', { name: 'Lights out' }).click();
  await expectPlayable(page, 'Lineage board. Select a node to place a shield.');
  expect(await overflow(page)).toBe(0);
  // The round waits for the player.
  await page.waitForTimeout(1500);
  await expect(page.getByText('Look around, then start')).toBeVisible();

  await page.goto('/embed/clinicflow');
  await page.getByRole('button', { name: /accept mission/i }).click();
  await page.getByRole('textbox').fill('clinic_id');
  await page.getByRole('textbox').press('Enter');
  await page.getByRole('button', { name: /Create a view that joins clinic_id/ }).click();
  await page.getByRole('button', { name: 'Go live' }).click();
  await expectPlayable(page, 'Embed pipeline');
  await page.getByRole('button', { name: /^Tenant filter/ }).click();
  await page.getByRole('button', { name: 'Empty slot 1' }).click();
  await expect(page.getByRole('button', { name: /Slot 1: Tenant filter/ })).toBeVisible();
  expect(await overflow(page)).toBe(0);
});
