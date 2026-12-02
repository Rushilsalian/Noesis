export interface TokenClaims {
  exp: number;
  aud: string | null;
}

function b64urlDecode(s: string): string {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Reads `exp` and `aud` from the payload WITHOUT verifying the signature. The server is the only
 * verifier; these values drive refresh timing and an early dashboard-id mismatch error only.
 */
export function decodeClaims(token: string): TokenClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const payload: unknown = JSON.parse(b64urlDecode(parts[1]));
    if (typeof payload !== 'object' || payload === null) return null;
    const p = payload as Record<string, unknown>;
    const exp = p['exp'];
    if (typeof exp !== 'number' || !Number.isFinite(exp)) return null;
    const aud = Array.isArray(p['aud']) ? p['aud'][0] : p['aud'];
    return { exp, aud: typeof aud === 'string' ? aud : null };
  } catch {
    return null;
  }
}
