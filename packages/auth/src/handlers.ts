import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiErrorBody, safeSiblingNext } from '@noesis/shared';
import { getAllowedReturnOrigins, SESSION_COOKIE_NAME } from './config';
import { extractClientIp, sanitizeUserAgent, verifyStateChangingOrigin } from './csrf';
import { clearSessionCookie, getUserFromRequest, setSessionCookie } from './next';
import {
  requestSignInCode,
  revokeAllUserSessions,
  revokeSessionByToken,
  verifyOneClickLink,
  verifySignInCode,
} from './service';

const RequestCodeBody = z.strictObject({
  email: z.string().trim().min(3).max(320),
  next: z.string().max(1024).optional(),
});

const VerifyCodeBody = z.union([
  z.strictObject({
    email: z.string().trim().min(3).max(320),
    code: z.string().trim().min(1).max(16),
    next: z.string().max(1024).optional(),
  }),
  z.strictObject({
    token: z.string().trim().min(16).max(512),
    next: z.string().max(1024).optional(),
  }),
]);

function readCookieFromRequest(request: Request, name: string): string | null {
  const raw = request.headers.get('cookie');
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function requestOrigin(request: Request): string {
  const u = new URL(request.url);
  const host = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() || request.headers.get('host')?.trim();
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || u.protocol.replace(/:$/, '');
  return host ? `${proto}://${host}` : u.origin;
}

function jsonNoStore(body: unknown, status = 200, retryAfterS?: number): NextResponse {
  const headers: Record<string, string> = { 'Cache-Control': 'no-store' };
  if (retryAfterS !== undefined) headers['Retry-After'] = String(retryAfterS);
  return NextResponse.json(body, { status, headers });
}

export async function handleRequestCodePost(request: Request): Promise<Response> {
  const requestId = randomUUID();
  if (!verifyStateChangingOrigin(request)) {
    return jsonNoStore(apiErrorBody('forbidden', 'Cross-origin request rejected.', requestId), 403);
  }
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonNoStore(apiErrorBody('validation_failed', 'Invalid JSON body.', requestId), 400);
  }
  const parsed = RequestCodeBody.safeParse(raw);
  if (!parsed.success) {
    return jsonNoStore(apiErrorBody('validation_failed', 'Enter a valid email address.', requestId), 400);
  }

  const res = await requestSignInCode({
    email: parsed.data.email,
    next: parsed.data.next ?? null,
    origin: requestOrigin(request),
    ip: extractClientIp(request),
  });

  if (!res.ok) {
    return jsonNoStore(
      { error: { code: res.code, message: res.message } },
      res.status,
      res.retryAfterS,
    );
  }
  return jsonNoStore(res.data, 200);
}

export async function handleVerifyPost(
  request: Request,
  defaultNext = '/app',
): Promise<Response> {
  const requestId = randomUUID();
  if (!verifyStateChangingOrigin(request)) {
    return jsonNoStore(apiErrorBody('forbidden', 'Cross-origin request rejected.', requestId), 403);
  }
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonNoStore(apiErrorBody('validation_failed', 'Invalid JSON body.', requestId), 400);
  }
  const parsed = VerifyCodeBody.safeParse(raw);
  if (!parsed.success) {
    return jsonNoStore(apiErrorBody('validation_failed', 'Enter a valid email and 6-digit code.', requestId), 400);
  }

  const previousSessionToken = readCookieFromRequest(request, SESSION_COOKIE_NAME);
  const ip = extractClientIp(request);
  const userAgent = sanitizeUserAgent(request.headers.get('user-agent'));

  const result =
    'token' in parsed.data
      ? await verifyOneClickLink({
          token: parsed.data.token,
          ip,
          userAgent,
          previousSessionToken,
        })
      : await verifySignInCode({
          email: parsed.data.email,
          code: parsed.data.code,
          ip,
          userAgent,
          previousSessionToken,
        });

  if (!result.ok) {
    return jsonNoStore({ error: { code: result.code, message: result.message } }, result.status);
  }

  const nextUrl = safeSiblingNext(parsed.data.next, defaultNext, {
    cookieDomain: process.env.NOESIS_COOKIE_DOMAIN,
    allowedOrigins: getAllowedReturnOrigins(),
  });

  const response = NextResponse.json(
    {
      ok: true,
      redirectTo: nextUrl,
      user: {
        id: result.data.user.id,
        email: result.data.user.email,
        name: result.data.user.name,
      },
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
  setSessionCookie(response, result.data.sessionToken, result.data.expiresAt, request.url);
  return response;
}

export async function handleSignOutPost(request: Request, redirectPath = '/sign-in'): Promise<Response> {
  const requestId = randomUUID();
  if (!verifyStateChangingOrigin(request)) {
    return jsonNoStore(apiErrorBody('forbidden', 'Cross-origin request rejected.', requestId), 403);
  }
  const token = readCookieFromRequest(request, SESSION_COOKIE_NAME);
  await revokeSessionByToken(token);

  const accept = request.headers.get('accept') ?? '';
  if (accept.includes('application/json')) {
    const res = jsonNoStore({ ok: true }, 200);
    clearSessionCookie(res, request.url);
    return res;
  }

  const dest = new URL(redirectPath, requestOrigin(request));
  const res = NextResponse.redirect(dest, 303);
  res.headers.set('Cache-Control', 'no-store');
  clearSessionCookie(res, request.url);
  return res;
}

export async function handleSignOutEverywherePost(
  request: Request,
  redirectPath = '/sign-in',
): Promise<Response> {
  const requestId = randomUUID();
  if (!verifyStateChangingOrigin(request)) {
    return jsonNoStore(apiErrorBody('forbidden', 'Cross-origin request rejected.', requestId), 403);
  }
  const user = await getUserFromRequest(request);
  if (user) {
    await revokeAllUserSessions(user.id);
  } else {
    const token = readCookieFromRequest(request, SESSION_COOKIE_NAME);
    await revokeSessionByToken(token);
  }

  const accept = request.headers.get('accept') ?? '';
  if (accept.includes('application/json')) {
    const res = jsonNoStore({ ok: true }, 200);
    clearSessionCookie(res, request.url);
    return res;
  }

  const dest = new URL(redirectPath, requestOrigin(request));
  const res = NextResponse.redirect(dest, 303);
  res.headers.set('Cache-Control', 'no-store');
  clearSessionCookie(res, request.url);
  return res;
}

export async function handleSessionGet(request: Request): Promise<Response> {
  const user = await getUserFromRequest(request);
  if (!user) {
    return jsonNoStore({ user: null }, 200);
  }
  return jsonNoStore(
    {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        isPlatformAdmin: user.isPlatformAdmin,
      },
    },
    200,
  );
}
