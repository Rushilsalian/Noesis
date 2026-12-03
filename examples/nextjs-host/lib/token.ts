import { DEMO_TENANTS, SESSION_COOKIE, readCookie, sessionSecret, verifySession, type DemoTenant } from './session';

type Env = Record<string, string | undefined>;
type FetchFn = typeof fetch;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(status: number, body: unknown): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function error(status: number, code: string, message: string): Response {
  return json(status, { error: { code, message } });
}

type MintFailure = { ok: false; status: number; code: string; message: string };
export type MintResult = { ok: true; token: string; expiresAt: string } | MintFailure;

const fail = (status: number, code: string, message: string): MintFailure => ({ ok: false, status, code, message });

/**
 * Mints an embed token for an already verified demo tenant, server side.
 *
 * Used by the token route (refreshes) and by the dashboard pages, which mint the first token while
 * rendering so the browser saves one round trip. The caller must pass a tenant taken from the
 * verified session cookie, never from request input. The API key never leaves the server, and
 * upstream error detail is logged as a status code only.
 */
export async function mintForTenant(
  tenant: DemoTenant,
  env: Env = process.env,
  fetchFn: FetchFn = fetch,
): Promise<MintResult> {
  const apiKey = env.NOESIS_API_KEY;
  const dashboardId = env.NOESIS_DASHBOARD_ID;
  let base: URL | null = null;
  try {
    base = env.NOESIS_BASE_URL ? new URL(env.NOESIS_BASE_URL) : null;
  } catch {
    base = null;
  }
  if (!apiKey || !dashboardId || !UUID.test(dashboardId) || !base || !/^https?:$/.test(base.protocol)) {
    console.error(JSON.stringify({ route: 'noesis-token', event: 'not_configured' }));
    return fail(500, 'not_configured', 'The demo is not configured.');
  }

  let res: Response;
  try {
    res = await fetchFn(new URL('/api/v1/embed-tokens', base), {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ dashboardId, tenantValue: tenant, userId: DEMO_TENANTS[tenant].userId }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    console.error(JSON.stringify({ route: 'noesis-token', event: 'upstream_unreachable' }));
    return fail(502, 'token_unavailable', 'Could not get a dashboard token.');
  }

  let parsed: unknown = null;
  try {
    parsed = await res.json();
  } catch {
    parsed = null;
  }
  const b = parsed as { token?: unknown; expiresAt?: unknown } | null;
  if (!res.ok || !b || typeof b.token !== 'string' || typeof b.expiresAt !== 'string') {
    console.error(JSON.stringify({ route: 'noesis-token', event: 'upstream_error', status: res.status }));
    return fail(502, 'token_unavailable', 'Could not get a dashboard token.');
  }
  return { ok: true, token: b.token, expiresAt: b.expiresAt };
}

/**
 * Token route: mints an embed token for the tenant in the signed session cookie.
 *
 * The tenant comes ONLY from the verified cookie. The request body and query string are never read.
 * Only `{ token, expiresAt }` is returned.
 */
export async function handleTokenRequest(
  request: Request,
  env: Env = process.env,
  fetchFn: FetchFn = fetch,
): Promise<Response> {
  // Same-origin callers only (a cross-site page must not trigger mints with the user's cookie).
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return error(403, 'forbidden', 'Forbidden.');

  const secret = sessionSecret(env);
  if (!secret) {
    console.error(JSON.stringify({ route: 'noesis-token', event: 'not_configured' }));
    return error(500, 'not_configured', 'The demo is not configured.');
  }
  const tenant = verifySession(readCookie(request.headers.get('cookie'), SESSION_COOKIE), secret);
  if (!tenant) return error(401, 'unauthenticated', 'Sign in first.');

  const minted = await mintForTenant(tenant, env, fetchFn);
  if (!minted.ok) return error(minted.status, minted.code, minted.message);
  return json(200, { token: minted.token, expiresAt: minted.expiresAt });
}
