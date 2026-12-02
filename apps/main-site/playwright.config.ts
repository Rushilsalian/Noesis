import { defineConfig } from '@playwright/test';

// Static site: no Supabase env. `pnpm -F main-site build` first for `start`;
// set PLAYWRIGHT_DEV=1 to use `next dev`.
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3002';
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
  ...(isLocal
    ? {
        webServer: {
          command: process.env.PLAYWRIGHT_DEV === '1' ? 'pnpm -F main-site dev' : 'pnpm -F main-site start',
          url: baseURL,
          reuseExistingServer: true,
          timeout: 120_000,
        },
      }
    : {}),
});
