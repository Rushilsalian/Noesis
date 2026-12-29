import { defineConfig } from '@playwright/test';

// BASE_URL targets a deployed preview. Without it the built app is started on :3003
// (run `pnpm -F playnoesis build` first).
const baseURL = process.env.BASE_URL ?? 'http://localhost:3003';
const isLocal = new URL(baseURL).hostname === 'localhost';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  workers: 2,
  timeout: 240_000,
  reporter: [['list']],
  use: { baseURL, viewport: { width: 1366, height: 768 }, trace: 'retain-on-failure' },
  ...(isLocal
    ? { webServer: { command: 'pnpm start', url: baseURL, reuseExistingServer: true, timeout: 120_000 } }
    : {}),
});
