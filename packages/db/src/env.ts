import { z } from 'zod';

const ServerSupabaseEnv = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_SECRET_KEY: z.string().min(1),
});

export type ServerSupabaseEnv = z.infer<typeof ServerSupabaseEnv>;

export function failEnv(issues: z.core.$ZodIssue[]): never {
  const names = [...new Set(issues.map((i) => String(i.path[0] ?? 'env')))].join(', ');
  throw new Error(`Invalid or missing environment variables: ${names}`);
}

/** Reads server-only Supabase URL + secret key at runtime (never ships an anon key to client bundles). */
export function getServerSupabaseEnv(
  env: Record<string, string | undefined> = process.env,
): ServerSupabaseEnv {
  const url = env.SUPABASE_URL?.trim() || env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const parsed = ServerSupabaseEnv.safeParse({
    SUPABASE_URL: url,
    SUPABASE_SECRET_KEY: env.SUPABASE_SECRET_KEY,
  });
  if (!parsed.success) failEnv(parsed.error.issues);
  return parsed.data;
}
