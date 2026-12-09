import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { loadTestEnv } from './env';
import { USER_ID_FILE } from './user-ids';

/** Fail fast with a clear message (no network calls) before any test runs. */
export function setup(): void {
  loadTestEnv();
  if (existsSync(USER_ID_FILE)) unlinkSync(USER_ID_FILE);
}

/**
 * Runs after all test files (and their afterAll cleanup). Fails the run if rows with this suite's
 * markers remain: workspaces with slug 'rls-%', lineage reports with share_slug 'RLS%', and the auth users recorded by this run.
 */
export async function teardown(): Promise<void> {
  const env = loadTestEnv();
  const svc = createClient(env.url, env.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const left: string[] = [];
  const ws = await svc
    .from('noesis_workspaces')
    .select('id', { count: 'exact', head: true })
    .like('slug', 'rls-%');
  if (ws.error) left.push(`workspaces query failed: ${ws.error.message}`);
  else if ((ws.count ?? 0) > 0) left.push(`${ws.count} workspaces with slug rls-%`);
  const lr = await svc
    .from('noesis_lineage_reports')
    .select('id', { count: 'exact', head: true })
    .like('share_slug', 'RLS%');
  if (lr.error) left.push(`lineage query failed: ${lr.error.message}`);
  else if ((lr.count ?? 0) > 0) left.push(`${lr.count} lineage reports with share_slug RLS%`);
  // Test users: verify only the ids this run recorded in noesis_users.
  let ids: string[] = [];
  if (existsSync(USER_ID_FILE)) {
    ids = readFileSync(USER_ID_FILE, 'utf8').split(/\r?\n/).filter(Boolean);
    unlinkSync(USER_ID_FILE);
  }
  if (ids.length > 0) {
    const res = await svc.from('noesis_users').select('id', { count: 'exact', head: true }).in('id', ids);
    if (res.error) left.push(`users query failed: ${res.error.message}`);
    else if ((res.count ?? 0) > 0) left.push(`${res.count} test rows in noesis_users`);
  }
  if (left.length > 0) throw new Error(`RLS cleanup left rows behind: ${left.join('; ')}`);
}
