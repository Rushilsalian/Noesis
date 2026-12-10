import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Page } from '@playwright/test';
import { loadTestEnv, type TestEnv } from './env';

// Lazy: env is loaded (and the project guard enforced) on first use, so `playwright test --list`
// still collects the specs on a machine without the dev-project variables.
let envCache: TestEnv | undefined;
const getEnv = (): TestEnv => (envCache ??= loadTestEnv());

let client: SupabaseClient | undefined;
export const svc: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_t, prop) {
    const env = getEnv();
    client ??= createClient(env.url, env.secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const value = Reflect.get(client, prop) as unknown;
    return typeof value === 'function' ? value.bind(client) : value;
  },
});

export const newRunId = (): string => randomUUID().slice(0, 8);

function hashToken(token: string): string {
  return createHmac('sha256', getEnv().authPepper).update(`token:v1:${token}`, 'utf8').digest('hex');
}

function hashCode(email: string, code: string): string {
  return createHmac('sha256', getEnv().authPepper)
    .update(`code:v1:${email.trim().toLowerCase()}\0${code}`, 'utf8')
    .digest('hex');
}

/** Creates a verified test user in `noesis_users` (email pattern noesis-rls+<run>-<tag>@example.com). */
export async function mkUser(runId: string, tag: string): Promise<{ id: string; email: string }> {
  const email = `noesis-rls+${runId}-${tag}@example.com`;
  const { data, error } = await svc
    .from('noesis_users')
    .insert({ email, email_verified_at: new Date().toISOString() })
    .select('id, email')
    .single();
  if (error || !data) throw new Error(`mkUser failed: ${error?.message}`);
  return { id: data.id as string, email: data.email as string };
}

/** Signs the page in through `/auth/verify` using a seeded `noesis_auth_codes` link token (no email sent). */
export async function signIn(page: Page, email: string, next = '/'): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  const code = '000000';
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  const { error } = await svc.from('noesis_auth_codes').insert({
    email: email.trim().toLowerCase(),
    code_hash: hashCode(email, code),
    link_token_hash: hashToken(token),
    purpose: 'sign_in',
    expires_at: expiresAt,
    ip_hash: hashToken('e2e'),
  });
  if (error) throw new Error(`seed sign-in token failed: ${error.message}`);

  await page.goto(`/auth/verify?token=${encodeURIComponent(token)}&next=${encodeURIComponent(next)}`);
  await page.getByRole('button', { name: /Continue to Lineage/i }).click();
  await page.waitForURL((url) => url.pathname !== '/auth/verify', { timeout: 15_000 });
}

/** Deletes only the given users' workspaces (cascade), auth codes, sessions, and `noesis_users` rows. */
export async function cleanupUsers(userIds: string[]): Promise<void> {
  for (const id of userIds) {
    const { data: userRow } = await svc.from('noesis_users').select('email').eq('id', id).maybeSingle();
    const { data: wsRows } = await svc.from('noesis_workspaces').select('id').eq('created_by', id);
    const ids = (wsRows ?? []).map((r: { id: string }) => r.id);
    if (ids.length > 0) await svc.from('noesis_workspaces').delete().in('id', ids);
    if (userRow?.email) {
      await svc.from('noesis_auth_codes').delete().eq('email', userRow.email);
    }
    await svc.from('noesis_users').delete().eq('id', id);
  }
}
