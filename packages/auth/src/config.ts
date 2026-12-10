export const SESSION_COOKIE_NAME = 'noesis_session';
export const CODE_TTL_MS = 10 * 60 * 1000;
export const MAX_CODE_ATTEMPTS = 5;
export const RESEND_COOLDOWN_MS = 60 * 1000;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
export const SESSION_TOUCH_INTERVAL_MS = 60 * 60 * 1000;
export const EMAIL_RATE_WINDOW_MS = 15 * 60 * 1000;
export const EMAIL_RATE_MAX = 6;
export const IP_RATE_WINDOW_MS = 15 * 60 * 1000;
export const IP_RATE_MAX = 20;
export const CLI_SESSION_TTL_DAYS = 90;

export function getAuthPepper(env: Record<string, string | undefined> = process.env): string {
  const raw = env.NOESIS_AUTH_PEPPER?.trim() ?? '';
  if (!raw) {
    throw new Error('Missing required environment variable: NOESIS_AUTH_PEPPER');
  }
  if (raw.length < 32) {
    throw new Error('Invalid environment variable: NOESIS_AUTH_PEPPER must be at least 32 characters');
  }
  return raw;
}

export function getRequiredCookieDomain(
  env: Record<string, string | undefined> = process.env,
): string {
  const raw = env.NOESIS_COOKIE_DOMAIN?.trim() ?? '';
  if (!raw) {
    throw new Error('Missing required environment variable: NOESIS_COOKIE_DOMAIN');
  }
  return raw;
}

function isLocalhostOrigin(requestUrl?: string): boolean {
  if (!requestUrl) return false;
  try {
    const u = new URL(requestUrl);
    return u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

function isLocalHttp(requestUrl?: string): boolean {
  if (!requestUrl) return false;
  try {
    const u = new URL(requestUrl);
    return u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1');
  } catch {
    return false;
  }
}

function isVercelAppOrigin(requestUrl?: string): boolean {
  if (!requestUrl) return false;
  try {
    const host = new URL(requestUrl).hostname.toLowerCase();
    return host.endsWith('.vercel.app');
  } catch {
    return false;
  }
}

export interface SessionCookieOptions {
  readonly httpOnly: true;
  readonly secure: boolean;
  readonly sameSite: 'lax';
  readonly path: '/';
  readonly domain?: string;
}

/**
 * Resolves `Set-Cookie` attributes from `NOESIS_COOKIE_DOMAIN` at runtime.
 * Falls back to host-only cookies on localhost and `.vercel.app` (Public Suffix List),
 * and requires `NOESIS_COOKIE_DOMAIN` on custom domains in deployed environments.
 */
export function resolveSessionCookieOptions(
  requestUrl?: string,
  env: Record<string, string | undefined> = process.env,
): SessionCookieOptions {
  const configured = env.NOESIS_COOKIE_DOMAIN?.trim();
  const deployed = Boolean(env.VERCEL_ENV) || env.NODE_ENV === 'production';

  if (configured) {
    return {
      httpOnly: true,
      secure: !isLocalHttp(requestUrl) || deployed,
      sameSite: 'lax',
      path: '/',
      domain: configured,
    };
  }

  if (!env.VERCEL_ENV && isLocalhostOrigin(requestUrl)) {
    return {
      httpOnly: true,
      secure: !isLocalHttp(requestUrl),
      sameSite: 'lax',
      path: '/',
    };
  }

  if (isVercelAppOrigin(requestUrl)) {
    return {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
    };
  }

  throw new Error('Missing required environment variable: NOESIS_COOKIE_DOMAIN');
}

export function getAllowedReturnOrigins(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const candidates = [
    env.NEXT_PUBLIC_SITE_URL,
    env.NEXT_PUBLIC_WEB_APP_URL,
    env.NEXT_PUBLIC_ATLAS_APP_URL,
    env.NEXT_PUBLIC_LINEAGE_APP_URL,
    env.NEXT_PUBLIC_APP_URL,
  ];
  const out: string[] = [];
  for (const raw of candidates) {
    if (!raw?.trim()) continue;
    try {
      out.push(new URL(raw.trim()).origin);
    } catch {
      // ignore invalid URL
    }
  }
  return out;
}

