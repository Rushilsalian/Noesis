import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';
import { loadTestEnv } from './env';

const env = loadTestEnv();
const runId = randomUUID().slice(0, 8);
const email = `noesis-rls+${runId}-e2e@example.com`;
const name = `E2E ${runId}`;
const slug = `e2e-${runId}`;

const svc: SupabaseClient = createClient(env.url, env.secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
let userId: string | undefined;

test.afterAll(async () => {
  // Own run's rows only: workspaces created by this test user, then the user.
  if (!userId) return;
  const { data } = await svc.from('noesis_workspaces').select('id').eq('created_by', userId);
  const ids = (data ?? []).map((r: { id: string }) => r.id);
  if (ids.length > 0) await svc.from('noesis_workspaces').delete().in('id', ids);
  await svc.auth.admin.deleteUser(userId);
});

test('unauthenticated /app redirects to /sign-in', async ({ page }) => {
  await page.goto('/app');
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByLabel('Email')).toBeVisible();
});

test('magic-link session -> create workspace -> shell -> sign out', async ({ page }) => {
  const created = await svc.auth.admin.createUser({
    email,
    email_confirm: true,
    app_metadata: { noesis_test: true },
  });
  if (created.error || !created.data.user)
    throw new Error(`createUser failed: ${created.error?.message}`);
  userId = created.data.user.id;

  const link = await svc.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link.data.properties?.hashed_token;
  if (link.error || !tokenHash) throw new Error(`generateLink failed: ${link.error?.message}`);

  await page.goto(
    `/auth/callback?token_hash=${encodeURIComponent(tokenHash)}&type=magiclink&next=/app`,
  );
  await expect(page).toHaveURL(/\/app\/new$/);
  await expect(page.getByRole('heading', { name: 'Create your workspace' })).toBeVisible();

  await page.getByLabel('Workspace name').fill(name);
  await page.getByLabel('URL').fill(slug);
  await page.getByRole('button', { name: 'Create workspace' }).click();

  await expect(page).toHaveURL(new RegExp(`/app/${slug}$`));
  await expect(page.getByRole('heading', { name: 'Your workspace is ready' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Workspace' })).toBeVisible();
  await expect(page.locator('summary', { hasText: name })).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/app');
  await expect(page).toHaveURL(/\/sign-in/);
});
