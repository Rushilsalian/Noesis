import { defineConfig } from '@playwright/test';
import { ALLOWED_HOST, loadTestEnv } from './e2e/env';

// Fails fast (before any browser or network) if env is missing or the project guard trips.
const testEnv = loadTestEnv();

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';
const isLocal = new URL(baseURL).hostname === 'localhost';

// The app servers always get the guarded test env, never stray shell variables.
if (new URL(testEnv.url).hostname !== ALLOWED_HOST) {
  throw new Error(`PROJECT GUARD: app server Supabase host must equal ${ALLOWED_HOST}.`);
}
const supabaseEnv = {
  NEXT_PUBLIC_SUPABASE_URL: testEnv.url,
  SUPABASE_SECRET_KEY: testEnv.secretKey,
  NOESIS_AUTH_PEPPER: testEnv.authPepper,
  ...(process.env.NOESIS_ACTION_SIGNING_KEY ? { NOESIS_ACTION_SIGNING_KEY: process.env.NOESIS_ACTION_SIGNING_KEY } : {}),
};

// Local only. `pnpm -F web build` (and `pnpm -F atlas build` for the Atlas check) first for `start`;
// set PLAYWRIGHT_DEV=1 to use `next dev` for web. Atlas is started on :3001 unless ATLAS_BASE_URL is set.
const webServers = [
  {
    command: process.env.PLAYWRIGHT_DEV === '1' ? 'pnpm -F web dev' : 'pnpm -F web start',
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120_000,
    env: supabaseEnv,
  },
  ...(process.env.ATLAS_BASE_URL
    ? []
    : [
        {
          command: 'pnpm -F atlas start',
          url: 'http://localhost:3001',
          reuseExistingServer: true,
          timeout: 120_000,
          env: supabaseEnv,
        },
      ]),
];

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    // Vercel Deployment Protection on preview URLs (never set for localhost; the token is never logged).
    ...(!isLocal && process.env.VERCEL_OIDC_TOKEN
      ? { extraHTTPHeaders: { 'x-vercel-trusted-oidc-idp-token': process.env.VERCEL_OIDC_TOKEN } }
      : {}),
  },
  ...(isLocal ? { webServer: webServers } : {}),
});
