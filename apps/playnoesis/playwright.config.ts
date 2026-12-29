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
  projects: [
    { name: 'desktop', testIgnore: '**/mobile.e2e.ts' },
    {
      name: 'phone',
      testMatch: ['**/mobile.e2e.ts', '**/full-run.e2e.ts'],
      use: { viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true, contextOptions: { reducedMotion: 'reduce' } },
    },
  ],
  ...(isLocal
    ? { webServer: { command: 'pnpm start', url: baseURL, reuseExistingServer: true, timeout: 120_000 } }
    : {}),
});
