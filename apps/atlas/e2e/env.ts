import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const ALLOWED_HOST = 'whegskwiqjcllpwkfiro.supabase.co';

export type TestEnv = { url: string; publishableKey: string; secretKey: string };

function findRepoRoot(start: string): string {
  let dir = start;
  for (;;) {
    if (existsSync(join(dir, 'pnpm-workspace.yaml'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) throw new Error('noesis atlas e2e: cannot find repo root');
    dir = parent;
  }
}

/** Returns the guarded dev-project test env, or null with a reason when it is not configured. */
export function tryLoadTestEnv(): { env: TestEnv } | { reason: string } {
  const file = join(findRepoRoot(process.cwd()), '.env.local');
  if (existsSync(file)) process.loadEnvFile(file);
  const names = [
    'NOESIS_TEST_SUPABASE_URL',
    'NOESIS_TEST_SUPABASE_PUBLISHABLE_KEY',
    'NOESIS_TEST_SUPABASE_SECRET_KEY',
  ] as const;
  const missing = names.filter((n) => !process.env[n]);
  if (missing.length > 0) return { reason: `missing env: ${missing.join(', ')}` };
  const url = process.env.NOESIS_TEST_SUPABASE_URL as string;
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    return { reason: 'NOESIS_TEST_SUPABASE_URL is not a valid URL' };
  }
  if (host !== ALLOWED_HOST) {
    throw new Error(`PROJECT GUARD: NOESIS_TEST_SUPABASE_URL host must equal ${ALLOWED_HOST}; refusing to run.`);
  }
  return {
    env: {
      url,
      publishableKey: process.env.NOESIS_TEST_SUPABASE_PUBLISHABLE_KEY as string,
      secretKey: process.env.NOESIS_TEST_SUPABASE_SECRET_KEY as string,
    },
  };
}
