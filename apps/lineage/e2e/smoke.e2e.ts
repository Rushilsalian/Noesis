import { expect, test } from '@playwright/test';

test('public pages render signed out', async ({ page }) => {
  expect((await page.goto('/'))?.status()).toBe(200);
  expect((await page.goto('/docs'))?.status()).toBe(200);
  expect((await page.goto('/s/does-not-exist'))?.status()).toBe(404);
});

test('CLI pages require sign-in', async ({ page }) => {
  await page.goto('/cli/tokens');
  await expect(page).toHaveURL(/\/sign-in\?next=/);
});
