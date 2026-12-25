import { expect, test } from '@playwright/test';

// Request-level only: maxRedirects 0, so nothing ever navigates to (or fetches from) the external
// Lineage host. Destination origin comes from NEXT_PUBLIC_LINEAGE_APP_URL as seen by the web server;
// default to http://localhost:3003 (apps/web/.env.example), override with LINEAGE_APP_URL if different.
const LINEAGE = new URL(process.env.LINEAGE_APP_URL ?? 'http://localhost:3003').origin;

const CASES: { from: string; to: string }[] = [
  { from: '/lineage', to: `${LINEAGE}/` },
  { from: '/lineage/s/AbCdEfGhIjKlMnOpQrStUv', to: `${LINEAGE}/s/AbCdEfGhIjKlMnOpQrStUv` },
  { from: '/docs/lineage', to: `${LINEAGE}/docs` },
  { from: '/cli/device', to: `${LINEAGE}/cli/device` },
  { from: '/cli/tokens', to: `${LINEAGE}/cli/tokens` },
];

for (const { from, to } of CASES) {
  test(`${from} -> 308 ${to}`, async ({ request }) => {
    const res = await request.get(from, { maxRedirects: 0 });
    expect(res.status()).toBe(308);
    expect(res.headers()['location']).toBe(to);
  });
}

test('API mounts for old CLIs are not redirected', async ({ request }) => {
  const res = await request.get('/api/v1/lineage/reports', { maxRedirects: 0 });
  expect(res.status()).not.toBe(308);
});
