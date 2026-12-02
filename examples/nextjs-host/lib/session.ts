import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * DEMO ONLY. A fake sign-in: pick one of two synthetic tenants. A real SaaS would authenticate
 * the user and derive the tenant from its own database. The tenant is what Noesis filters on.
 */
export const DEMO_TENANTS = {
  acme: { label: 'Acme Corp', userId: 'acme-demo-user' },
  globex: { label: 'Globex', userId: 'globex-demo-user' },
} as const;

export type DemoTenant = keyof typeof DEMO_TENANTS;

export const SESSION_COOKIE = 'demo_session';
export const SESSION_MAX_AGE_S = 8 * 60 * 60;
const MIN_SECRET_LENGTH = 32;

export function isDemoTenant(v: unknown): v is DemoTenant {
  return typeof v === 'string' && Object.hasOwn(DEMO_TENANTS, v);
}

function mac(secret: string, value: string): string {
  return createHmac('sha256', secret).update(`noesis-demo-session:${value}`).digest('base64url');
}

/** Returns the usable secret, or null (fail closed) when it is missing or too short. */
export function sessionSecret(env: Record<string, string | undefined> = process.env): string | null {
  const s = env.DEMO_SESSION_SECRET;
  return s && s.length >= MIN_SECRET_LENGTH ? s : null;
}

export function signSession(tenant: DemoTenant, secret: string): string {
  return `${tenant}.${mac(secret, tenant)}`;
}

/** The tenant of a valid signed cookie value, else null. */
export function verifySession(cookieValue: string | undefined, secret: string): DemoTenant | null {
  if (!cookieValue) return null;
  const i = cookieValue.indexOf('.');
  if (i < 0) return null;
  const tenant = cookieValue.slice(0, i);
  const given = Buffer.from(cookieValue.slice(i + 1));
  if (!isDemoTenant(tenant)) return null;
  const expected = Buffer.from(mac(secret, tenant));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return tenant;
}

export function readCookie(header: string | null, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}
