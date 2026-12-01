import { expect, test } from '@playwright/test';

// Atlas is a separate app. Locally playwright.config.ts starts it on :3001; for a deployed Atlas
// set ATLAS_BASE_URL. Pure HTTP check, no Supabase or browser session needed.
const atlas = process.env.ATLAS_BASE_URL ?? 'http://localhost:3001';

const isLocalRun = new URL(process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000').hostname === 'localhost';
test.skip(!isLocalRun && !process.env.ATLAS_BASE_URL, 'remote run without ATLAS_BASE_URL');

test('atlas /map redirects signed-out users to /sign-in?next=/map', async ({ request }) => {
  const res = await request.get(`${atlas}/map`, { maxRedirects: 0 });
  expect([307, 308]).toContain(res.status());
  const loc = new URL(res.headers()['location'] as string, atlas);
  expect(loc.pathname).toBe('/sign-in');
  expect(loc.searchParams.get('next')).toBe('/map');
});

test('atlas /map/sub is also protected', async ({ request }) => {
  const res = await request.get(`${atlas}/map/sub`, { maxRedirects: 0 });
  expect([307, 308]).toContain(res.status());
});
