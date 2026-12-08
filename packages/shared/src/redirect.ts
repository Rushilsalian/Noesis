const CONTROL_OR_SPACE = /[\u0000- \u007f-\u009f]/;

/**
 * Open-redirect guard. Accepts only same-origin absolute paths: starts with a
 * single '/', not '//' or '/\', no control chars/whitespace/backslashes, and
 * the percent-decoded form must satisfy the same rules. Pure: safe in client code.
 */
export function safeNext(next: string | null | undefined, fallback: string): string {
  if (typeof next !== 'string' || next.length === 0) return fallback;
  if (!next.startsWith('/')) return fallback;
  if (next.startsWith('//') || next.startsWith('/\\')) return fallback;
  if (CONTROL_OR_SPACE.test(next) || next.includes('\\')) return fallback;
  let decoded: string;
  try {
    decoded = decodeURIComponent(next);
  } catch {
    return fallback;
  }
  if (
    decoded.startsWith('//') ||
    decoded.startsWith('/\\') ||
    decoded.includes('\\') ||
    CONTROL_OR_SPACE.test(decoded)
  ) {
    return fallback;
  }
  // Normalise dot segments ('/..//x', '/.//x') so the result can never start with '//'.
  const base = 'http://n.invalid';
  let resolved: URL;
  try {
    resolved = new URL(next, base);
  } catch {
    return fallback;
  }
  if (resolved.origin !== base || resolved.pathname.startsWith('//')) return fallback;
  return resolved.pathname + resolved.search + resolved.hash;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Loose client-side check; the auth server is the authority. */
export function isPlausibleEmail(value: string): boolean {
  const v = value.trim();
  return v.length <= 254 && EMAIL.test(v);
}

/** Noesis email sign-in codes are 6 digits. */
export function isValidOtpCode(value: string): boolean {
  return /^\d{6}$/.test(value);
}

/**
 * Allows either a same-origin path (`safeNext`) OR an HTTPS URL on a sibling Noesis subdomain
 * (matching `cookieDomain` or `allowedOrigins`) for cross-app sign-in returns.
 */
export function safeSiblingNext(
  next: string | null | undefined,
  fallback: string,
  opts?: {
    readonly cookieDomain?: string | null | undefined;
    readonly allowedOrigins?: readonly string[] | undefined;
  },
): string {
  if (typeof next !== 'string' || next.length === 0) return fallback;
  if (next.startsWith('/')) return safeNext(next, fallback);
  if (CONTROL_OR_SPACE.test(next) || next.includes('\\')) return fallback;

  let parsed: URL;
  try {
    parsed = new URL(next);
  } catch {
    return fallback;
  }
  if (parsed.username !== '' || parsed.password !== '') return fallback;

  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (parsed.protocol !== 'https:' && !isLocalHttp) return fallback;

  if (opts?.allowedOrigins?.includes(parsed.origin)) {
    return parsed.toString();
  }

  const rawDomain = opts?.cookieDomain?.trim().toLowerCase().replace(/^\.+/, '');
  if (rawDomain) {
    const host = parsed.hostname.toLowerCase();
    if (host === rawDomain || host.endsWith(`.${rawDomain}`)) {
      return parsed.toString();
    }
  }

  return fallback;
}

/** Email-link verification target. `next` is encoded; the endpoint re-validates it. */
export function buildCallbackUrl(origin: string, next: string): string {
  return `${origin}/auth/verify?next=${encodeURIComponent(next)}`;
}
