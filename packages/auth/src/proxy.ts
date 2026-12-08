import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME } from './config';
import { clearSessionCookie, setSessionCookie } from './next';
import { getSessionByToken } from './service';
import type { AuthUser } from './types';

export interface AuthProxyResult {
  readonly response: NextResponse;
  readonly user: AuthUser | null;
}

/**
 * Validates the `noesis_session` cookie on incoming requests, refreshes sliding
 * cookie expiry when the session was touched, and clears invalid cookies.
 */
export async function handleAuthProxy(request: NextRequest): Promise<AuthProxyResult> {
  const response = NextResponse.next({ request });
  const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) {
    return { response, user: null };
  }

  const session = await getSessionByToken(rawToken);
  if (!session) {
    try {
      clearSessionCookie(response, request.url);
    } catch {
      // Ignore if NOESIS_COOKIE_DOMAIN is missing in misconfigured preview; user stays null
    }
    return { response, user: null };
  }

  if (session.refreshed) {
    try {
      setSessionCookie(response, rawToken, session.expiresAt, request.url);
    } catch {
      // Ignore cookie-domain error on refresh; caller still has valid AuthUser
    }
  }

  return { response, user: session.user };
}

