import { randomBytes } from 'node:crypto';
import { SignJWT, decodeProtectedHeader, errors, jwtVerify } from 'jose';
import { EmbedClaims, EmbedJwtHeader, MAX_EMBED_TOKEN_BYTES } from '@noesis/shared';

export interface SigningKey {
  kid: string;
  secret: Uint8Array;
}
export interface SigningKeys {
  current: SigningKey;
  previous?: SigningKey;
}

const KEY_RE = /^(v[0-9]{1,4}):([A-Za-z0-9+/_-]+={0,2})$/;
export const CLOCK_TOLERANCE_S = 30;

function parseKey(raw: string): SigningKey {
  const m = KEY_RE.exec(raw.trim());
  if (!m?.[1] || !m[2]) throw new Error('bad_signing_key');
  const secret = new Uint8Array(Buffer.from(m[2].replace(/-/g, '+').replace(/_/g, '/'), 'base64'));
  if (secret.length < 32) throw new Error('signing_key_too_short');
  return { kid: m[1], secret };
}

/** `NOESIS_EMBED_SIGNING_KEY="v<n>:<base64>=32+ bytes"` and optional `_PREVIOUS` (rotation). */
export function loadSigningKeys(env: Record<string, string | undefined> = process.env): SigningKeys {
  const cur = env.NOESIS_EMBED_SIGNING_KEY?.trim();
  if (!cur) throw new Error('signing_key_missing');
  const current = parseKey(cur);
  const prev = env.NOESIS_EMBED_SIGNING_KEY_PREVIOUS?.trim();
  if (!prev) return { current };
  const previous = parseKey(prev);
  if (previous.kid === current.kid) throw new Error('signing_key_kid_clash');
  return { current, previous };
}

/** `noesis:embed:<VERCEL_ENV or development>`, bound into every token. */
export function embedIssuer(env: Record<string, string | undefined> = process.env): string {
  const e = (env.VERCEL_ENV ?? 'development').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  return `noesis:embed:${e || 'development'}`;
}

const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
/** 22 base62 characters from the CSPRNG (rejection sampling, no modulo bias). */
export function newJti(): string {
  let out = '';
  while (out.length < 22) {
    for (const b of randomBytes(32)) {
      if (b < 248 && out.length < 22) out += BASE62[b % 62];
    }
  }
  return out;
}

export type UnsignedClaims = Omit<EmbedClaims, 'iat' | 'nbf' | 'exp' | 'jti' | 'iss'>;

export async function signEmbedToken(
  claims: UnsignedClaims,
  ttlSeconds: number,
  keys: SigningKeys,
  opts: { issuer?: string; nowMs?: number; jti?: string } = {},
): Promise<{ token: string; expiresAt: Date; claims: EmbedClaims }> {
  const iat = Math.floor((opts.nowMs ?? Date.now()) / 1000);
  const full: EmbedClaims = EmbedClaims.parse({
    ...claims,
    iss: opts.issuer ?? embedIssuer(),
    iat,
    nbf: iat,
    exp: iat + ttlSeconds,
    jti: opts.jti ?? newJti(),
  });
  const token = await new SignJWT({ ...full })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT', kid: keys.current.kid })
    .sign(keys.current.secret);
  if (Buffer.byteLength(token) > MAX_EMBED_TOKEN_BYTES) throw new Error('token_too_large');
  return { token, expiresAt: new Date(full.exp * 1000), claims: full };
}

export type VerifyResult =
  | { ok: true; claims: EmbedClaims }
  /** Bad signature, algorithm, kid, issuer, audience, nbf or shape: uniformly `invalid_token`. */
  | { ok: false; reason: 'invalid' }
  /** Signature valid but past `exp` (plus tolerance): `expired_token`. */
  | { ok: false; reason: 'expired'; claims: EmbedClaims };

const INVALID: VerifyResult = { ok: false, reason: 'invalid' };

/**
 * Verify sequence: size and shape, pinned header, HMAC with the key named by `kid`, then strict
 * claims. Every pre-signature failure is the same `invalid`. `audience` is checked when known.
 */
export async function verifyEmbedToken(
  token: string,
  keys: SigningKeys,
  opts: { issuer?: string; audience?: string; nowMs?: number } = {},
): Promise<VerifyResult> {
  if (token.length === 0 || token.length > MAX_EMBED_TOKEN_BYTES || token.split('.').length !== 3) return INVALID;
  let kid: string;
  try {
    const header = EmbedJwtHeader.safeParse(decodeProtectedHeader(token));
    if (!header.success) return INVALID;
    kid = header.data.kid;
  } catch {
    return INVALID;
  }
  const key = kid === keys.current.kid ? keys.current : kid === keys.previous?.kid ? keys.previous : null;
  if (!key) return INVALID;
  try {
    const { payload } = await jwtVerify(token, key.secret, {
      algorithms: ['HS256'],
      issuer: opts.issuer ?? embedIssuer(),
      ...(opts.audience ? { audience: opts.audience } : {}),
      clockTolerance: CLOCK_TOLERANCE_S,
      currentDate: new Date(opts.nowMs ?? Date.now()),
    });
    const claims = EmbedClaims.safeParse(payload);
    return claims.success ? { ok: true, claims: claims.data } : INVALID;
  } catch (e) {
    if (e instanceof errors.JWTExpired) {
      // jose verifies the signature before it checks `exp`, so this payload is authentic. It lets
      // the route authorize the origin and answer `expired_token` where the SDK can read it.
      const claims = EmbedClaims.safeParse(e.payload);
      return claims.success ? { ok: false, reason: 'expired', claims: claims.data } : INVALID;
    }
    return INVALID;
  }
}
