import { expect, test } from '@playwright/test';
import { cleanupUsers, mkUser, newRunId, signIn } from './helpers';

const runId = newRunId();
const name = `E2E ${runId}`;
const slug = `e2e-${runId}`;

let userId: string | undefined;

test.afterAll(async () => {
  if (userId) await cleanupUsers([userId]);
});

test('unauthenticated /app redirects to /sign-in', async ({ page }) => {
  await page.goto('/app');
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByLabel('Email')).toBeVisible();
});

test('email-link session -> create workspace -> shell -> sign out', async ({ page }) => {
  const user = await mkUser(runId, 'foundation');
  userId = user.id;

  await signIn(page, user.email, '/app');
  await expect(page).toHaveURL(/\/app\/new$/);
  await expect(page.getByRole('heading', { name: 'Create your workspace' })).toBeVisible();

  await page.getByLabel('Workspace name').fill(name);
  await page.getByLabel('URL').fill(slug);
  await page.getByRole('button', { name: 'Create workspace' }).click();

  await expect(page).toHaveURL(new RegExp(`/app/${slug}$`));
  await expect(page.getByRole('heading', { name: 'Your workspace is ready' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Workspace' })).toBeVisible();
  await expect(page.locator('summary', { hasText: name })).toBeVisible();

  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/app');
  await expect(page).toHaveURL(/\/sign-in/);
});
