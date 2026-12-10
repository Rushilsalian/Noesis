import { defineConfig } from '@playwright/test';

// BASE_URL targets a deployed preview. Never point this at the production deployment.
// Without it, the Lineage app is started locally on :3003 (run `pnpm -F lineage build` first).
const baseURL = process.env.BASE_URL ?? process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3003';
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
          command: 'pnpm -F lineage start',
          url: baseURL,
          reuseExistingServer: true,
          timeout: 120_000,
        },
      }
    : {}),
});
