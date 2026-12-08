import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import type { NextResponse } from 'next/server';
import { isRlsPoolConfigured, withUserRls } from '@noesis/db/rls';
import { createServiceSupabase } from '@noesis/db/service';
import type { MemberRole } from '@noesis/shared';
import { resolveSessionCookieOptions, SESSION_COOKIE_NAME, SESSION_TTL_SECONDS } from './config';
import { getSessionByToken } from './service';
import type { AuthUser } from './types';

const ROLE_RANK: Readonly<Record<MemberRole, number>> = {
  owner: 0,
  admin: 1,
  editor: 2,
  viewer: 3,
};

function parseCookieHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

export async function getUserFromRequest(request: Request): Promise<AuthUser | null> {
  const token = parseCookieHeader(request.headers.get('cookie'), SESSION_COOKIE_NAME);
  if (!token) return null;
  const res = await getSessionByToken(token);
  return res?.user ?? null;
}

/** Reads the signed-in Noesis user from the `noesis_session` cookie (memoised per RSC request). */
export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const res = await getSessionByToken(token);
  return res?.user ?? null;
});

/** Requires a signed-in user in a Server Component / Server Action; redirects to `/sign-in` otherwise. */
export async function requireUser(nextPath = '/app'): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/sign-in?next=${encodeURIComponent(nextPath)}`);
  }
  return user;
}

/** Requires a workspace member with at least `minRole` (`owner` > `admin` > `editor` > `viewer`). */
export async function requireRole(
  workspaceId: string,
  minRole: MemberRole = 'viewer',
  nextPath = '/app',
): Promise<{ readonly user: AuthUser; readonly role: MemberRole }> {
  const user = await requireUser(nextPath);
  let role: MemberRole | null = null;

  if (isRlsPoolConfigured()) {
    role = await withUserRls(user.id, async (client) => {
      const r = await client.query<{ role: MemberRole }>(
        'select role from public.noesis_workspace_members where workspace_id = $1 and user_id = $2 limit 1',
        [workspaceId, user.id],
      );
      return r.rows[0]?.role ?? null;
    });
  } else {
    const db = createServiceSupabase();
    const { data } = await db
      .from('noesis_workspace_members')
      .select('role')
      .eq('workspace_id', workspaceId)
      .eq('user_id', user.id)
      .maybeSingle();
    role = (data?.role as MemberRole | undefined) ?? null;
  }

  if (!role || ROLE_RANK[role] > ROLE_RANK[minRole]) {
    notFound();
  }
  return { user, role };
}

/** Requires a signed-in user with `noesis_users.is_platform_admin = true`. */
export async function requirePlatformAdmin(nextPath = '/admin/payments'): Promise<AuthUser> {
  const user = await requireUser(nextPath);
  if (!user.isPlatformAdmin) {
    notFound();
  }
  return user;
}

export function setSessionCookie(
  response: NextResponse,
  token: string,
  expiresAtIso: string,
  requestUrl?: string,
  env: Record<string, string | undefined> = process.env,
): void {
  const opts = resolveSessionCookieOptions(requestUrl, env);
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: opts.httpOnly,
    secure: opts.secure,
    sameSite: opts.sameSite,
    path: opts.path,
    ...(opts.domain ? { domain: opts.domain } : {}),
    expires: new Date(expiresAtIso),
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(
  response: NextResponse,
  requestUrl?: string,
  env: Record<string, string | undefined> = process.env,
): void {
  const opts = resolveSessionCookieOptions(requestUrl, env);
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: opts.httpOnly,
    secure: opts.secure,
    sameSite: opts.sameSite,
    path: opts.path,
    ...(opts.domain ? { domain: opts.domain } : {}),
    maxAge: 0,
    expires: new Date(0),
  });
}

