import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from './types';
import { failEnv } from './env';

const ServiceEnv = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().min(1),
});

export type ServiceEnv = z.infer<typeof ServiceEnv>;

export function getServiceEnv(): ServiceEnv {
  const parsed = ServiceEnv.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  });
  if (!parsed.success) failEnv(parsed.error.issues);
  return parsed.data;
}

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
