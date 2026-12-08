import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Page } from '@playwright/test';
import { tryLoadTestEnv, type TestEnv } from './env';

const loaded = tryLoadTestEnv();
export const skipReason: string | null = 'reason' in loaded ? loaded.reason : null;
const env: TestEnv | null = 'env' in loaded ? loaded.env : null;

function svc(): SupabaseClient {
  if (!env) throw new Error('test env not configured');
  return createClient(env.url, env.secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

function hashToken(token: string): string {
  if (!env) throw new Error('test env not configured');
  return createHmac('sha256', env.authPepper).update(`token:v1:${token}`, 'utf8').digest('hex');
}

function hashCode(email: string, code: string): string {
  if (!env) throw new Error('test env not configured');
  return createHmac('sha256', env.authPepper)
    .update(`code:v1:${email.trim().toLowerCase()}\0${code}`, 'utf8')
    .digest('hex');
}

export const newRunId = (): string => randomUUID().slice(0, 8);

export type Fixture = { userId: string; email: string; workspaceId: string; slug: string };

/** Creates a verified user and an rls-prefixed workspace on the dev project; plan 'atlas' or 'free'. */
export async function mkEntitled(runId: string, tag: string, plan: 'atlas' | 'free'): Promise<Fixture> {
  const s = svc();
  const email = `noesis-rls+${runId}-atle2e-${tag}@example.com`;
  const u = await s
    .from('noesis_users')
    .insert({ email, email_verified_at: new Date().toISOString() })
    .select('id, email')
    .single();
  if (u.error || !u.data) throw new Error(`mkEntitled user failed: ${u.error?.message}`);
  const userId = u.data.id as string;
  const slug = `rls-${runId}-atle2e-${tag}`;
  const w = await s.rpc('noesis_create_workspace', { p_name: `E2E ${runId} ${tag}`, p_slug: slug, p_owner: userId });
  if (w.error || !w.data) throw new Error(`workspace failed: ${w.error?.message}`);
  const workspaceId = (w.data as { id: string }).id;
  if (plan !== 'free') {
    const up = await s.from('noesis_workspaces').update({ plan }).eq('id', workspaceId);
    if (up.error) throw new Error(`plan failed: ${up.error.message}`);
  }
  return { userId, email, workspaceId, slug };
}

/** True when the dev DB holds boundaries and at least one project (data prerequisite). */
export async function hasAtlasData(): Promise<boolean> {
  const s = svc();
  const mm = await s.from('noesis_atlas_micromarkets').select('id', { count: 'exact', head: true });
  const pr = await s.from('noesis_atlas_projects').select('id', { count: 'exact', head: true });
  return (mm.count ?? 0) > 0 && (pr.count ?? 0) > 0;
}

export async function cleanup(fixtures: Fixture[]): Promise<void> {
  const s = svc();
  for (const f of fixtures) {
    await s.from('noesis_workspaces').delete().eq('id', f.workspaceId);
    await s.from('noesis_auth_codes').delete().eq('email', f.email.trim().toLowerCase());
    await s.from('noesis_users').delete().eq('id', f.userId);
  }
}

/** Signs in through the real Atlas `/auth/verify` using a seeded `noesis_auth_codes` link token (no email sent). */
export async function signIn(page: Page, email: string, next = '/map'): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  const { error } = await svc().from('noesis_auth_codes').insert({
    email: email.trim().toLowerCase(),
    code_hash: hashCode(email, '000000'),
    link_token_hash: hashToken(token),
    purpose: 'sign_in',
    expires_at: expiresAt,
    ip_hash: hashToken('atlas-e2e'),
  });
  if (error) throw new Error(`seed sign-in token failed: ${error.message}`);

  await page.goto(`/auth/verify?token=${encodeURIComponent(token)}&next=${encodeURIComponent(next)}`);
  await page.getByRole('button', { name: /Continue to Atlas/i }).click();
  await page.waitForURL((url) => url.pathname !== '/auth/verify', { timeout: 15_000 });
}

export function pct(xs: number[], p: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))] ?? NaN;
}
