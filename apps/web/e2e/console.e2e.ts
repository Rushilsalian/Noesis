import { expect, test } from '@playwright/test';
import { cleanupUsers, mkUser, newRunId, signIn, svc } from './helpers';

const runId = newRunId();
const userIds: string[] = [];

test.afterAll(async () => {
  await cleanupUsers(userIds);
});

test('non-member slug returns 404 and leaks nothing', async ({ page }) => {
  const owner = await mkUser(runId, 'own');
  const other = await mkUser(runId, 'oth');
  userIds.push(owner.id, other.id);
  const slug = `e2e-${runId}-priv`;
  const created = await svc.rpc('noesis_create_workspace', {
    p_name: `Private ${runId}`,
    p_slug: slug,
    p_owner: owner.id,
  });
  expect(created.error).toBeNull();

  await signIn(page, other.email, '/app');
  await expect(page).toHaveURL(/\/app\/new$/);
  const res = await page.goto(`/app/${slug}`);
  expect(res?.status()).toBe(404);
  await expect(page.getByText(`Private ${runId}`)).toHaveCount(0);
  const unknown = await page.goto(`/app/e2e-${runId}-does-not-exist`);
  expect(unknown?.status()).toBe(404);
});

test('slug_taken shows an inline slug error and creates nothing', async ({ page }) => {
  const owner = await mkUser(runId, 'tk1');
  const other = await mkUser(runId, 'tk2');
  userIds.push(owner.id, other.id);
  const slug = `e2e-${runId}-taken`;
  const created = await svc.rpc('noesis_create_workspace', {
    p_name: `Taken ${runId}`,
    p_slug: slug,
    p_owner: owner.id,
  });
  expect(created.error).toBeNull();

  await signIn(page, other.email, '/app/new');
  await expect(page).toHaveURL(/\/app\/new$/);
  await page.getByLabel('Workspace name').fill('Wanted');
  await page.getByLabel('URL').fill(slug);
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByText('That URL is taken')).toBeVisible();
  await expect(page).toHaveURL(/\/app\/new$/);
  const { data } = await svc
    .from('noesis_workspace_members')
    .select('workspace_id')
    .eq('user_id', other.id);
  expect(data).toHaveLength(0);
});
