import 'server-only';
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { getServerSupabaseEnv } from './env';

export { getServerSupabaseEnv as getServiceEnv };

/**
 * Service-role client: bypasses RLS. Server-only.
 * Reserved for auth internals, cron jobs, storage, and explicit platform-admin actions.
 */
export function createServiceSupabase() {
  const env = getServerSupabaseEnv();
  return createClient<Database>(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
