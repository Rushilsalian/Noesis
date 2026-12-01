import { z } from 'zod';

const PublicEnv = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

export type PublicEnv = z.infer<typeof PublicEnv>;

export function failEnv(issues: z.core.$ZodIssue[]): never {
  // Names only; never echo values.
  const names = [...new Set(issues.map((i) => String(i.path[0] ?? 'env')))].join(', ');
  throw new Error(`Invalid or missing environment variables: ${names}`);
}

/**
 * Lazy: parsed on call, never at import time, so `next build` needs no secrets.
 * NEXT_PUBLIC_* are referenced statically so Next can inline them in client bundles.
 */
export function getPublicEnv(): PublicEnv {
  const parsed = PublicEnv.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  if (!parsed.success) failEnv(parsed.error.issues);
  return parsed.data;
}
