import { defineConfig } from '@playwright/test';
import { loadTestEnv } from './e2e/env';

// Fails fast (before any browser or network) if env is missing or the project guard trips.
const testEnv = loadTestEnv();

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';
const isLocal = new URL(baseURL).hostname === 'localhost';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [['list']],
  use: { baseURL, trace: 'retain-on-failure' },
  // Local only. `pnpm -F web build` first for `start` (default); set PLAYWRIGHT_DEV=1 to use `next dev`.
  ...(isLocal
    ? {
        webServer: {
          command: process.env.PLAYWRIGHT_DEV === '1' ? 'pnpm -F web dev' : 'pnpm -F web start',
          url: baseURL,
          reuseExistingServer: true,
          timeout: 120_000,
          env: {
            NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? testEnv.url,
            NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
              process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? testEnv.publishableKey,
            SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY ?? testEnv.secretKey,
          },
        },
      }
    : {}),
});
