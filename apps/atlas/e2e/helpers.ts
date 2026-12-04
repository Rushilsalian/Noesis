import { randomUUID } from 'node:crypto';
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

export const newRunId = (): string => randomUUID().slice(0, 8);

export type Fixture = { userId: string; email: string; workspaceId: string; slug: string };

/** Creates a confirmed user and an rls-prefixed workspace on the dev project; plan 'atlas' or 'free'. */
export async function mkEntitled(runId: string, tag: string, plan: 'atlas' | 'free'): Promise<Fixture> {
  const s = svc();
  const email = `noesis-rls+${runId}-atle2e-${tag}@example.com`;
  const u = await s.auth.admin.createUser({ email, email_confirm: true, app_metadata: { noesis_test: true } });
  if (u.error || !u.data.user) throw new Error(`createUser failed: ${u.error?.message}`);
  const slug = `rls-${runId}-atle2e-${tag}`;
  const w = await s.rpc('noesis_create_workspace', { p_name: `E2E ${runId} ${tag}`, p_slug: slug, p_owner: u.data.user.id });
  if (w.error || !w.data) throw new Error(`workspace failed: ${w.error?.message}`);
  const workspaceId = (w.data as { id: string }).id;
  if (plan !== 'free') {
    const up = await s.from('noesis_workspaces').update({ plan }).eq('id', workspaceId);
    if (up.error) throw new Error(`plan failed: ${up.error.message}`);
  }
  return { userId: u.data.user.id, email, workspaceId, slug };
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
    await s.auth.admin.deleteUser(f.userId);
  }
}

/** Signs in through the real Atlas /auth/callback using a generateLink token (no email sent). */
export async function signIn(page: Page, email: string, next = '/map'): Promise<void> {
  const link = await svc().auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link.data.properties?.hashed_token;
  if (link.error || !tokenHash) throw new Error(`generateLink failed: ${link.error?.message}`);
  await page.goto(
    `/auth/callback?token_hash=${encodeURIComponent(tokenHash)}&type=magiclink&next=${encodeURIComponent(next)}`,
  );
}

export function pct(xs: number[], p: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))] ?? NaN;
}
