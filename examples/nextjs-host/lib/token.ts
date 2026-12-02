import { DEMO_TENANTS, SESSION_COOKIE, readCookie, sessionSecret, verifySession } from './session';

type Env = Record<string, string | undefined>;
type FetchFn = typeof fetch;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(status: number, body: unknown): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function error(status: number, code: string, message: string): Response {
  return json(status, { error: { code, message } });
}

/**
 * Mints an embed token for the tenant in the signed session cookie.
 *
 * The tenant comes ONLY from the verified cookie. The request body and query string are never read.
 * The API key stays on the server; only `{ token, expiresAt }` is returned. Upstream error detail is
 * logged as a status code only and never returned.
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
  const apiKey = env.NOESIS_API_KEY;
  const dashboardId = env.NOESIS_DASHBOARD_ID;
  let base: URL | null = null;
  try {
    base = env.NOESIS_BASE_URL ? new URL(env.NOESIS_BASE_URL) : null;
  } catch {
    base = null;
  }
  if (!secret || !apiKey || !dashboardId || !UUID.test(dashboardId) || !base || !/^https?:$/.test(base.protocol)) {
    console.error(JSON.stringify({ route: 'noesis-token', event: 'not_configured' }));
    return error(500, 'not_configured', 'The demo is not configured.');
  }

  const tenant = verifySession(readCookie(request.headers.get('cookie'), SESSION_COOKIE), secret);
  if (!tenant) return error(401, 'unauthenticated', 'Sign in first.');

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
    return error(502, 'token_unavailable', 'Could not get a dashboard token.');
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
    return error(502, 'token_unavailable', 'Could not get a dashboard token.');
  }
  return json(200, { token: b.token, expiresAt: b.expiresAt });
}
