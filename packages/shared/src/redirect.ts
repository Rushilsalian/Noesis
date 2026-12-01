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

/** Supabase email OTP codes are 6 to 10 digits depending on project settings. */
export function isValidOtpCode(value: string): boolean {
  return /^\d{6,10}$/.test(value);
}

/** Email-link redirect target. `next` is encoded; the callback re-validates it. */
export function buildCallbackUrl(origin: string, next: string): string {
  return `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
}
