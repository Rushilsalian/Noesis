/**
 * Origin protection for state-changing requests.
 * Rejects mismatched origins, `'null'` origins, credentialed URLs, and cross-site Sec-Fetch-Site.
 */
export function verifyStateChangingOrigin(request: Request): boolean {
  const reqOrigin = expectedRequestOrigin(request);
  if (!reqOrigin) return false;

  const origin = request.headers.get('origin');
  if (origin !== null) {
    if (origin === 'null') return false;
    try {
      const parsed = new URL(origin);
      if (parsed.username !== '' || parsed.password !== '') return false;
      return parsed.origin === reqOrigin;
    } catch {
      return false;
    }
  }

  const fetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return false;
  }

  const referer = request.headers.get('referer');
  if (referer !== null) {
    try {
      const parsed = new URL(referer);
      if (parsed.username !== '' || parsed.password !== '') return false;
      return parsed.origin === reqOrigin;
    } catch {
      return false;
    }
  }

  return true;
}

function expectedRequestOrigin(request: Request): string | null {
  try {
    const url = new URL(request.url);
    const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    const host = forwardedHost || request.headers.get('host')?.trim();
    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    const proto = forwardedProto || url.protocol.replace(/:$/, '');
    if (host) {
      return new URL(`${proto}://${host}`).origin;
    }
    return url.origin;
  } catch {
    return null;
  }
}

export function extractClientIp(request: Request): string {
  const xff = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return xff || request.headers.get('x-real-ip')?.trim() || 'unknown';
}

export function sanitizeUserAgent(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let cleaned = '';
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    if (code >= 0x20 && code !== 0x7f) cleaned += ch;
  }
  const trimmed = cleaned.trim().slice(0, 256);
  return trimmed || null;
}

