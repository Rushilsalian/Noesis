import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const ALLOWED_HOST = 'whegskwiqjcllpwkfiro.supabase.co';

export type TestEnv = {
  url: string;
  secretKey: string;
  authPepper: string;
};

function findRepoRoot(start: string): string {
  let dir = start;
  for (;;) {
    if (existsSync(join(dir, 'pnpm-workspace.yaml'))) return dir;
    const parent = dirname(dir);
    if (parent === dir)
      throw new Error('noesis tests: cannot find repo root (pnpm-workspace.yaml)');
    dir = parent;
  }
}

/**
 * Loads the root .env.local (does not override real environment variables),
 * requires the dev-project NOESIS_TEST_* + NOESIS_AUTH_PEPPER variables and enforces the project guard.
 * Throws before any network call. Never prints values.
 */
export function loadTestEnv(): TestEnv {
  const file = join(findRepoRoot(process.cwd()), '.env.local');
  if (existsSync(file)) process.loadEnvFile(file);

  const names = [
    'NOESIS_TEST_SUPABASE_URL',
    'NOESIS_TEST_SUPABASE_SECRET_KEY',
    'NOESIS_AUTH_PEPPER',
  ] as const;
  const missing = names.filter((n) => !process.env[n]);
  if (missing.length > 0) {
    throw new Error(
      `MISSING ENV: ${missing.join(', ')}. Set them in the root .env.local (see .env.example). ` +
        'The RLS/e2e suites run against the dev project and must not be skipped.',
    );
  }
  const url = process.env.NOESIS_TEST_SUPABASE_URL as string;
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error('NOESIS_TEST_SUPABASE_URL is not a valid URL.');
  }
  if (host !== ALLOWED_HOST) {
    throw new Error(
      `PROJECT GUARD: NOESIS_TEST_SUPABASE_URL host must equal ${ALLOWED_HOST}; refusing to run.`,
    );
  }
  return {
    url,
    secretKey: process.env.NOESIS_TEST_SUPABASE_SECRET_KEY as string,
    authPepper: process.env.NOESIS_AUTH_PEPPER as string,
  };
}
