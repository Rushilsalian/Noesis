import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Page } from '@playwright/test';
import { loadTestEnv } from './env';

const env = loadTestEnv();

export const svc: SupabaseClient = createClient(env.url, env.secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export const newRunId = (): string => randomUUID().slice(0, 8);

/** Creates a confirmed test user (email pattern noesis-rls+<run>-<tag>@example.com). */
export async function mkUser(runId: string, tag: string): Promise<{ id: string; email: string }> {
  const email = `noesis-rls+${runId}-${tag}@example.com`;
  const { data, error } = await svc.auth.admin.createUser({
    email,
    email_confirm: true,
    app_metadata: { noesis_test: true },
  });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  return { id: data.user.id, email };
}

/** Signs the page in through the real /auth/callback using a generateLink token (no email sent). */
export async function signIn(page: Page, email: string, next = '/app'): Promise<void> {
  const link = await svc.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link.data.properties?.hashed_token;
  if (link.error || !tokenHash) throw new Error(`generateLink failed: ${link.error?.message}`);
  await page.goto(
    `/auth/callback?token_hash=${encodeURIComponent(tokenHash)}&type=magiclink&next=${encodeURIComponent(next)}`,
  );
}

/** Deletes only the given users' workspaces (cascade) and then the users. */
export async function cleanupUsers(userIds: string[]): Promise<void> {
  for (const id of userIds) {
    const { data } = await svc.from('noesis_workspaces').select('id').eq('created_by', id);
    const ids = (data ?? []).map((r: { id: string }) => r.id);
    if (ids.length > 0) await svc.from('noesis_workspaces').delete().in('id', ids);
    await svc.auth.admin.deleteUser(id);
  }
}
