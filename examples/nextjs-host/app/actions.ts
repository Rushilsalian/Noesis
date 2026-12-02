'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE, SESSION_MAX_AGE_S, isDemoTenant, sessionSecret, signSession } from '../lib/session';

/** Demo sign-in. Switching tenant is just signing in again as the other one. */
export async function signIn(formData: FormData): Promise<void> {
  const tenant = formData.get('tenant');
  const secret = sessionSecret();
  if (!isDemoTenant(tenant) || !secret) redirect('/?error=1');
  (await cookies()).set(SESSION_COOKIE, signSession(tenant, secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_S,
  });
  redirect('/dashboard');
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/');
}
