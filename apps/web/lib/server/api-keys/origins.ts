import { EmbedOrigin } from '@noesis/shared';

const FORBIDDEN_CHARS = /[\s\u0000-\u001f\u007f*\\]/u;

/**
 * Normalises user input to an exact origin, or returns null when it is not acceptable.
 * Accepted: scheme + host [+ port], with an optional bare trailing slash. Upper-case hosts and
 * default ports (`https://x.com:443`) are normalised. Rejected: paths, query, fragment, userinfo,
 * wildcards, whitespace/control characters, `http:` except localhost/127.0.0.1, ports > 65535.
 */
export function normalizeEmbedOrigin(input: string): string | null {
  const raw = input.trim();
  if (raw.length === 0 || raw.length > 255) return null;
  if (FORBIDDEN_CHARS.test(raw)) return null;
  if (raw.includes('?') || raw.includes('#') || raw.includes('@')) return null;
  if (!/^https?:\/\//i.test(raw)) return null;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username !== '' || url.password !== '' || url.search !== '' || url.hash !== '') return null;
  if (url.pathname !== '/') return null;
  if (url.hostname === '' || url.hostname.endsWith('.')) return null;

  const origin = url.origin.toLowerCase();
  if (origin === 'null') return null;
  // Final gate: the same rules the database check and the shared contract enforce.
  const checked = EmbedOrigin.safeParse(origin);
  return checked.success ? checked.data : null;
}
