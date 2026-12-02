import { createHash } from 'node:crypto';
import { Dashboard, EmbedClaims } from '@noesis/shared';
import { jsonError, jsonOk, logEvent } from '../http';
import { fail, rateLimited, type EResult } from '../embed/result';
import type { Db } from '../db';
import { allowUnauthenticatedFailure, rateLimitHit } from '../rate-limit';
import { loadSigningKeys, verifyEmbedToken, type SigningKeys } from './jwt';

export const EMBED_JTI_LIMIT = 300;
export const EMBED_KEY_LIMIT = 3000;
export const EMBED_TENANT_LIMIT = 1200;

const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
} as const;

/** Uniform preflight answer: no data, so no origin oracle. */
export function preflightResponse(request: Request): Response {
  const origin = request.headers.get('origin');
  const headers = new Headers({
    ...BASE_HEADERS,
    'Access-Control-Allow-Methods': 'GET, POST',
    'Access-Control-Allow-Headers': 'authorization, content-type',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  });
  if (origin) headers.set('Access-Control-Allow-Origin', origin);
  return new Response(null, { status: 204, headers });
}

/** JSON response with embed headers. `allowedOrigin` is set only once the origin was authorized. */
export function embedResponse<T>(r: EResult<T>, requestId: string, allowedOrigin: string | null): Response {
  const res = r.ok
    ? jsonOk(r.body, r.status, requestId)
    : jsonError(r.status, r.code, r.message, requestId, r.details);
  if (!r.ok && r.retryAfterS !== undefined) res.headers.set('Retry-After', String(Math.max(1, Math.ceil(r.retryAfterS))));
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.append('Vary', 'Origin');
  if (allowedOrigin) res.headers.set('Access-Control-Allow-Origin', allowedOrigin);
  return res;
}

export function bearerToken(request: Request): string | null {
  const h = request.headers.get('authorization');
  const m = h ? /^Bearer ([A-Za-z0-9._-]+)$/.exec(h) : null;
  return m?.[1] ?? null;
}

export interface EmbedAuth {
  claims: EmbedClaims;
  spec: Dashboard;
  publishedVersion: number;
  /** The request Origin, authorized by `noesis_embed_authorize`. */
  origin: string;
}

export type AuthOutcome =
  | { ok: true; auth: EmbedAuth }
  /** `allowedOrigin` is non-null only when the origin itself was authorized. */
  | { ok: false; result: EResult<never>; allowedOrigin: string | null };

let cachedKeys: SigningKeys | null = null;
function signingKeys(): SigningKeys {
  cachedKeys ??= loadSigningKeys();
  return cachedKeys;
}
export function resetSigningKeyCache(): void {
  cachedKeys = null;
}

export function tenantBucketId(ws: string, tenant: string | number): string {
  return `${ws}:${createHash('sha256').update(`${typeof tenant}:${String(tenant)}`).digest('hex')}`;
}

export function hashId(v: string): string {
  return createHash('sha256').update(v).digest('hex').slice(0, 16);
}

/**
 * Both embed routes: verify the JWT first (uniform errors before the signature passes), then
 * authorize (key, dashboard, origin) in parallel with the durable rate limits. Values come only
 * from verified claims and the request Origin. Any limiter failure denies (fail closed).
 */
export async function authenticateEmbed(
  request: Request,
  db: Db,
  requestId: string,
  route: string,
  audience?: string,
): Promise<AuthOutcome> {
  const invalid = (): AuthOutcome => ({
    ok: false,
    allowedOrigin: null,
    result: allowUnauthenticatedFailure(request) ? fail('invalid_token') : rateLimited(30),
  });
  const token = bearerToken(request);
  if (!token) return invalid();
  let keys: SigningKeys;
  try {
    keys = signingKeys();
  } catch {
    logEvent({ requestId, route, event: 'signing_key_config_error' });
    return { ok: false, allowedOrigin: null, result: fail('internal') };
  }
  const verified = await verifyEmbedToken(token, keys, audience ? { audience } : {});
  if (!verified.ok) {
    if (verified.reason === 'expired') {
      return {
        ok: false,
        allowedOrigin: null,
        result: allowUnauthenticatedFailure(request) ? fail('expired_token') : rateLimited(30),
      };
    }
    return invalid();
  }
  const claims = verified.claims;
  const origin = request.headers.get('origin') ?? '';

  const [authz, verdict] = await Promise.all([
    db.rpc('noesis_embed_authorize', {
      p_workspace_id: claims.ws,
      p_dashboard_id: claims.aud,
      p_api_key_id: claims.akid,
      p_origin: origin,
    }),
    rateLimitHit([
      { bucket: 'embed.jti', id: claims.jti, limit: EMBED_JTI_LIMIT },
      { bucket: 'embed.akid', id: claims.akid, limit: EMBED_KEY_LIMIT },
      { bucket: 'embed.tenant', id: tenantBucketId(claims.ws, claims.tenant_value), limit: EMBED_TENANT_LIMIT },
    ]),
  ]);
  if (authz.error) {
    logEvent({ requestId, route, event: 'authorize_failed', ...(authz.error.code ? { pgCode: authz.error.code } : {}) });
    return { ok: false, allowedOrigin: null, result: fail('internal') };
  }
  const row = Array.isArray(authz.data) ? authz.data[0] : undefined;
  switch (row?.status) {
    case 'ok':
      break;
    case 'key_revoked':
      // Indistinguishable from a bad token.
      return { ok: false, allowedOrigin: null, result: fail('invalid_token') };
    case 'not_found':
      return { ok: false, allowedOrigin: null, result: fail('not_found') };
    case 'origin_not_allowed':
      return { ok: false, allowedOrigin: null, result: fail('origin_not_allowed') };
    default:
      return { ok: false, allowedOrigin: null, result: fail('internal') };
  }
  if (verdict.state !== 'ok') {
    logEvent({ requestId, route, event: verdict.state === 'limited' ? 'rate_limited' : 'rate_limit_unavailable' });
    return { ok: false, allowedOrigin: origin, result: rateLimited(verdict.retryAfterS) };
  }
  const spec = Dashboard.safeParse(row.published_spec);
  if (!spec.success || typeof row.published_version !== 'number') {
    return { ok: false, allowedOrigin: origin, result: fail('internal') };
  }
  return { ok: true, auth: { claims, spec: spec.data, publishedVersion: row.published_version, origin } };
}
