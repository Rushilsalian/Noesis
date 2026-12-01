import 'server-only';
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { getServiceEnv } from './env';

/**
 * Service-role client: bypasses RLS. Server-only. Callers MUST check
 * session and workspace membership explicitly before use.
 */
export function createServiceSupabase() {
  const env = getServiceEnv();
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
