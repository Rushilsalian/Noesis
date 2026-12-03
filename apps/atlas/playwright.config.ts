import { defineConfig } from '@playwright/test';
import { ALLOWED_HOST, tryLoadTestEnv } from './e2e/env';

// BASE_URL targets a deployed preview. Never point this at the production deployment.
// Without it, the Atlas app is started locally on :3001 (run `pnpm -F atlas build` first).
const baseURL = process.env.BASE_URL ?? process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3001';
const isLocal = new URL(baseURL).hostname === 'localhost';

const loaded = tryLoadTestEnv();
const supabaseEnv =
  'env' in loaded
    ? {
        NEXT_PUBLIC_SUPABASE_URL: loaded.env.url,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: loaded.env.publishableKey,
        SUPABASE_SECRET_KEY: loaded.env.secretKey,
      }
    : null;
if (supabaseEnv && new URL(supabaseEnv.NEXT_PUBLIC_SUPABASE_URL).hostname !== ALLOWED_HOST) {
  throw new Error(`PROJECT GUARD: Supabase host must equal ${ALLOWED_HOST}.`);
}

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL,
    // The Vercel OIDC bypass token is added per same-origin request by e2e/fixtures.ts, never through
    // extraHTTPHeaders (it would leak to third-party hosts). No traces while it is set (they record headers).
    trace: !isLocal && process.env.VERCEL_OIDC_TOKEN ? 'off' : 'retain-on-failure',
    acceptDownloads: true,
  },
  ...(isLocal && supabaseEnv
    ? {
        webServer: {
          command: 'pnpm -F atlas start',
          url: baseURL,
          reuseExistingServer: true,
          timeout: 120_000,
          env: supabaseEnv,
        },
      }
    : {}),
});
