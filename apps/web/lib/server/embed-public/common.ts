import { createHash, createHmac } from 'node:crypto';
import { MAX_EMBED_TOKEN_TTL_S, Dashboard, EmbedClaims } from '@noesis/shared';
import { jsonError, jsonOk, logEvent } from '../http';
import { fail, rateLimited, type EResult } from '../embed/result';
import type { Db } from '../db';
import { allowUnauthenticatedFailure, rateLimitHit, type LimitVerdict } from '../rate-limit';
import { loadSigningKeys, verifyEmbedToken, type SigningKeys } from './jwt';

export const EMBED_JTI_LIMIT = 300;
/**
 * Per-API-key safety CEILING, deliberately high: the key bucket is shared by every tenant of a
 * host, so it must not be the thing that throttles ordinary multi-tenant traffic (the per-tenant
 * 1200/min and per-jti 300/min buckets are the hard limits). The planned 3000/min alert
 * threshold (`embed.key_soft_limit`) needs the RPC to return the hit count; follow-up migration.
 */
export const EMBED_KEY_LIMIT = 30000;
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

/**
 * Tenant bucket id: HMAC (NOESIS_TENANT_HASH_SECRET) over the workspace and the tenant value as a
 * string, so `12` and `'12'` share a bucket. The raw value never reaches the database.
 */
export const TENANT_HASH_SECRET_MIN_LENGTH = 16;

export function tenantHashSecretOk(secret = process.env.NOESIS_TENANT_HASH_SECRET): secret is string {
  return typeof secret === 'string' && secret.length >= TENANT_HASH_SECRET_MIN_LENGTH;
}

/** Throws when the secret is missing or short: there is no unkeyed fallback. */
export function tenantBucketId(ws: string, tenant: string | number): string {
  const secret = process.env.NOESIS_TENANT_HASH_SECRET;
  if (!tenantHashSecretOk(secret)) throw new Error('tenant_hash_secret_missing');
  return `${ws}:${createHmac('sha256', secret).update(`${ws}:${String(tenant)}`).digest('hex')}`;
}

export function hashId(v: string): string {
  return createHash('sha256').update(v).digest('hex').slice(0, 16);
}

type Authz = { kind: 'ok'; spec: unknown; version: unknown } | { kind: 'deny'; result: EResult<never> };

async function authorizeOrigin(db: Db, claims: EmbedClaims, origin: string, requestId: string, route: string): Promise<Authz> {
  const authz = await db.rpc('noesis_embed_authorize', {
    p_workspace_id: claims.ws,
    p_dashboard_id: claims.aud,
    p_api_key_id: claims.akid,
    p_origin: origin,
  });
  if (authz.error) {
    logEvent({ requestId, route, event: 'authorize_failed', ...(authz.error.code ? { pgCode: authz.error.code } : {}) });
    return { kind: 'deny', result: fail('internal') };
  }
  const row = Array.isArray(authz.data) ? authz.data[0] : undefined;
  switch (row?.status) {
    case 'ok':
      return { kind: 'ok', spec: row.published_spec, version: row.published_version };
    case 'key_revoked':
      // Indistinguishable from a bad token.
      return { kind: 'deny', result: fail('invalid_token') };
    case 'not_found':
      return { kind: 'deny', result: fail('not_found') };
    case 'origin_not_allowed':
      return { kind: 'deny', result: fail('origin_not_allowed') };
    default:
      return { kind: 'deny', result: fail('internal') };
  }
}

/**
 * Both embed routes: verify the JWT first (uniform errors before the signature passes), then
 * authorize (key, dashboard, origin) with the jti limit in parallel. Only AFTER the origin is
 * authorized are the wider buckets counted, narrow to wide and one at a time (tenant, then API
 * key), stopping at the first denial: a denied narrow bucket never burns a wider one, and a
 * request from a disallowed origin burns nothing shared. Any limiter failure denies (fail closed).
 *
 * Round trips for an authorized request: 3 sequential (authorize || jti, tenant, akid).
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
  const origin = request.headers.get('origin') ?? '';
  if (!verified.ok) {
    if (verified.reason === 'expired') {
      if (audience && verified.claims.aud !== audience) return invalid();
      // Only recently expired tokens (SDK refresh races) touch the database; anything older is
      // answered with no DB work and no ACAO.
      const ageS = Date.now() / 1000 - verified.claims.exp;
      if (ageS > MAX_EMBED_TOKEN_TTL_S) return { ok: false, allowedOrigin: null, result: fail('expired_token') };
      if (!allowUnauthenticatedFailure(request)) return { ok: false, allowedOrigin: null, result: rateLimited(30) };
      // The signature is valid, so the claims are authentic: let an allowed origin read the code.
      // The jti bucket is counted in parallel with authorize; a limiter failure denies.
      const [a, jtiVerdict] = await Promise.all([
        authorizeOrigin(db, verified.claims, origin, requestId, route),
        rateLimitHit([{ bucket: 'embed.jti', id: verified.claims.jti, limit: EMBED_JTI_LIMIT }]),
      ]);
      return {
        ok: false,
        allowedOrigin: a.kind === 'ok' && jtiVerdict.state === 'ok' ? origin : null,
        result: fail('expired_token'),
      };
    }
    return invalid();
  }
  const claims = verified.claims;
  if (!tenantHashSecretOk()) {
    logEvent({ requestId, route, event: 'tenant_hash_secret_config_error' });
    return { ok: false, allowedOrigin: null, result: fail('internal') };
  }

  const [authz, jti] = await Promise.all([
    authorizeOrigin(db, claims, origin, requestId, route),
    rateLimitHit([{ bucket: 'embed.jti', id: claims.jti, limit: EMBED_JTI_LIMIT }]),
  ]);
  if (authz.kind === 'deny') return { ok: false, allowedOrigin: null, result: authz.result };

  const limited = (v: Exclude<LimitVerdict, { state: 'ok' }>): AuthOutcome => {
    logEvent({ requestId, route, event: v.state === 'limited' ? 'rate_limited' : 'rate_limit_unavailable' });
    return { ok: false, allowedOrigin: origin, result: rateLimited(v.retryAfterS) };
  };
  if (jti.state !== 'ok') return limited(jti);
  const tenant = await rateLimitHit([
    { bucket: 'embed.tenant', id: tenantBucketId(claims.ws, claims.tenant_value), limit: EMBED_TENANT_LIMIT },
  ]);
  if (tenant.state !== 'ok') return limited(tenant);
  const key = await rateLimitHit([{ bucket: 'embed.akid', id: claims.akid, limit: EMBED_KEY_LIMIT }]);
  if (key.state !== 'ok') return limited(key);

  const spec = Dashboard.safeParse(authz.spec);
  if (!spec.success || typeof authz.version !== 'number') {
    return { ok: false, allowedOrigin: origin, result: fail('internal') };
  }
  return { ok: true, auth: { claims, spec: spec.data, publishedVersion: authz.version, origin } };
}
