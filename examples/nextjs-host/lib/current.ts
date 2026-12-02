import { cookies } from 'next/headers';
import { SESSION_COOKIE, sessionSecret, verifySession, type DemoTenant } from './session';

export async function currentTenant(): Promise<DemoTenant | null> {
  const secret = sessionSecret();
  if (!secret) return null;
  return verifySession((await cookies()).get(SESSION_COOKIE)?.value, secret);
}
