import { NextResponse, type NextRequest } from 'next/server';

/**
 * CSRF guard for state-changing requests. If an Origin header is present it
 * must normalise to the request's own origin. 'null' and malformed values are
 * rejected. A missing Origin is allowed (non-browser clients; SameSite cookies
 * cover browsers).
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin === null) return true;
  try {
    const parsed = new URL(origin);
    // Browsers never send userinfo in Origin; reject it outright.
    if (parsed.username !== '' || parsed.password !== '') return false;
    return parsed.origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

/**
 * Redirect an unauthenticated request to `signInPath` with `?next=<path+query>`,
 * carrying refreshed/cleared session cookies over from `refreshed`.
 */
export function redirectToSignIn(
  request: NextRequest,
  refreshed: NextResponse,
  signInPath = '/sign-in',
): NextResponse {
  const { pathname, search } = request.nextUrl;
  const url = request.nextUrl.clone();
  url.pathname = signInPath;
  url.search = '';
  url.searchParams.set('next', pathname + search);
  const redirect = NextResponse.redirect(url);
  for (const cookie of refreshed.cookies.getAll()) redirect.cookies.set(cookie);
  redirect.headers.set('Cache-Control', 'no-store');
  return redirect;
}
