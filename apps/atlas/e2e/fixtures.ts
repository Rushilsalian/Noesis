import { test as base, type BrowserContext } from '@playwright/test';

/**
 * Vercel Deployment Protection bypass for preview URLs. The OIDC token is attached ONLY to requests
 * whose origin equals the BASE_URL origin (never via extraHTTPHeaders, which would also send it to
 * third parties such as tiles.openfreemap.org). Tracing is disabled when the token is set (see
 * playwright.config.ts) so the token cannot land in a trace archive. Never logged.
 */
const baseUrl = process.env.BASE_URL ?? process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3001';
const baseOrigin = new URL(baseUrl).origin;
const token = process.env.VERCEL_OIDC_TOKEN;
const protectedPreview = !!token && new URL(baseUrl).hostname !== 'localhost';
const HEADER = 'x-vercel-trusted-oidc-idp-token';

/** Headers for APIRequestContext calls (page.request / request), which context.route does not see. */
export function bypassHeaders(): Record<string, string> {
  return protectedPreview ? { [HEADER]: token as string } : {};
}

/** Adds the bypass header to same-origin requests of a context. Call on contexts made with browser.newContext(). */
export async function protectContext(context: BrowserContext): Promise<void> {
  if (!protectedPreview) return;
  await context.route('**/*', async (route) => {
    const req = route.request();
    if (new URL(req.url()).origin === baseOrigin) {
      await route.continue({ headers: { ...req.headers(), [HEADER]: token as string } });
    } else {
      await route.continue();
    }
  });
}

export const test = base.extend({
  context: async ({ context }, provide) => {
    await protectContext(context);
    await provide(context);
  },
});

export { expect } from '@playwright/test';
