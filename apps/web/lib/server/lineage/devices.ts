import { createHmac } from 'node:crypto';
import { createServiceSupabase } from '@noesis/db/service';
import {
  DeviceLookupResponse,
  DeviceStartResponse,
  DeviceTokenResponse,
  type DeviceStartRequest,
  type ListCliTokensResponse,
} from '@noesis/shared';
import { CLI_SCOPE } from './auth';
import {
  generateCliToken,
  generateDeviceCode,
  generateUserCode,
  normaliseUserCode,
  sha256Hex,
} from './generators';
import { allow } from './rate-limit';
import { failResult, okResult, type Result } from './result';

export const DEVICE_TTL_SECONDS = 600;
export const TOKEN_TTL_DAYS = 90;
const START_PER_IP_PER_HOUR = 10;
const GLOBAL_PENDING_CAP = 2000;
/** Lookup + approve + deny attempts combined, per user. */
const ATTEMPTS_PER_USER_PER_10_MIN = 20;

const internal = () => failResult(500, 'internal', 'Something went wrong.');
const codeNotFound = () => failResult(404, 'not_found', 'Code not found or expired.');

export interface DeviceStartContext {
  ipHash: string;
  country: string | null;
  userAgent: string | null;
  client: DeviceStartRequest;
}

/** Client IP from platform headers. Never stored or logged raw. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || request.headers.get('x-real-ip') || 'unknown';
}

/**
 * HMAC-SHA256 (hex) of the IP keyed with IP_HASH_SECRET. Throws (handler returns 500) in
 * production when the secret is missing; development falls back to a fixed local key.
 */
export function hashIp(ip: string, secret: string | undefined = process.env.IP_HASH_SECRET): string {
  let key = secret;
  if (!key) {
    if (process.env.NODE_ENV === 'production') throw new Error('IP_HASH_SECRET is not set');
    key = 'noesis-dev-only-ip-hash-secret';
  }
  return createHmac('sha256', key).update(ip).digest('hex');
}

export function requestCountry(request: Request): string | null {
  const c = request.headers.get('x-vercel-ip-country')?.toUpperCase();
  return c && /^[A-Z]{2}$/.test(c) ? c : null;
}

export function requestUserAgent(request: Request): string | null {
  const raw = request.headers.get('user-agent') ?? '';
  let ua = '';
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    if (code >= 0x20 && code !== 0x7f) ua += ch;
  }
  ua = ua.slice(0, 256);
  return ua === '' ? null : ua;
}

export async function startDeviceFlow(
  ctx: DeviceStartContext,
  origin: string,
): Promise<Result<DeviceStartResponse>> {
  const service = createServiceSupabase();
  const nowMs = Date.now();

  // DB-backed per-IP limit (spans instances and survives cold starts).
  const perIp = await service
    .from('noesis_cli_device_codes')
    .select('id', { count: 'exact', head: true })
    .eq('ip_hash', ctx.ipHash)
    .gte('created_at', new Date(nowMs - 60 * 60 * 1000).toISOString());
  if (perIp.error) return internal();
  if ((perIp.count ?? 0) >= START_PER_IP_PER_HOUR) {
    return failResult(429, 'rate_limited', 'Too many requests. Try again later.');
  }

  const pending = await service
    .from('noesis_cli_device_codes')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending')
    .gt('expires_at', new Date(nowMs).toISOString());
  if (pending.error) return internal();
  if ((pending.count ?? 0) >= GLOBAL_PENDING_CAP) {
    return failResult(429, 'rate_limited', 'Too many requests. Try again later.');
  }

  const deviceCode = generateDeviceCode();
  const expiresAt = new Date(nowMs + DEVICE_TTL_SECONDS * 1000).toISOString();
  // user_code is unique only while pending, so a collision is retried with a fresh code.
  for (let attempt = 0; attempt < 5; attempt++) {
    const userCode = generateUserCode();
    const { error } = await service.from('noesis_cli_device_codes').insert({
      device_code_hash: sha256Hex(deviceCode),
      user_code: userCode,
      expires_at: expiresAt,
      ip_hash: ctx.ipHash,
      ip_country: ctx.country,
      user_agent: ctx.userAgent,
      client_name: ctx.client.clientName ?? null,
      client_version: ctx.client.clientVersion ?? null,
    });
    if (!error) {
      return okResult(
        DeviceStartResponse.parse({
          deviceCode,
          userCode,
          verificationUri: `${origin}/cli/device`,
          expiresIn: 600,
          interval: 5,
        }),
        201,
      );
    }
    if (error.code !== '23505') return internal();
  }
  return internal();
}

function attemptAllowed(userId: string): boolean {
  return allow(`device-attempt:${userId}`, ATTEMPTS_PER_USER_PER_10_MIN, 10 * 60 * 1000);
}

/** Server-derived context for the approval screen (the user must type the code). */
export async function lookupDeviceCode(
  userId: string,
  rawUserCode: string,
): Promise<Result<DeviceLookupResponse>> {
  if (!attemptAllowed(userId)) {
    return failResult(429, 'rate_limited', 'Too many attempts. Try again later.');
  }
  const userCode = normaliseUserCode(rawUserCode);
  if (!userCode) return codeNotFound();
  const service = createServiceSupabase();
  const { data, error } = await service
    .from('noesis_cli_device_codes')
    .select('created_at, ip_country, client_name, client_version, user_agent')
    .eq('user_code', userCode)
    .eq('status', 'pending')
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();
  if (error) return internal();
  if (!data) return codeNotFound();
  const requestedAt = new Date(data.created_at);
  return okResult(
    DeviceLookupResponse.parse({
      requestedAt: requestedAt.toISOString(),
      minutesAgo: Math.max(0, Math.floor((Date.now() - requestedAt.getTime()) / 60_000)),
      country: data.ip_country,
      clientName: data.client_name,
      clientVersion: data.client_version,
      userAgent: data.user_agent,
    }),
  );
}

async function decideDeviceCode(
  userId: string,
  rawUserCode: string,
  decision: 'approved' | 'denied',
): Promise<Result<{ ok: true }>> {
  if (!attemptAllowed(userId)) {
    return failResult(429, 'rate_limited', 'Too many attempts. Try again later.');
  }
  const userCode = normaliseUserCode(rawUserCode);
  if (!userCode) return codeNotFound();

  const service = createServiceSupabase();
  const now = new Date().toISOString();
  const { data, error } = await service
    .from('noesis_cli_device_codes')
    .update(
      decision === 'approved'
        ? { status: 'approved', user_id: userId, approved_at: now }
        : { status: 'denied' },
    )
    .eq('user_code', userCode)
    .eq('status', 'pending')
    .gt('expires_at', now)
    .select('id')
    .maybeSingle();
  if (error) return internal();
  if (!data) return codeNotFound();
  return okResult({ ok: true });
}

/** Binds a pending, unexpired user code to the signed-in user. */
export function approveDeviceCode(userId: string, rawUserCode: string) {
  return decideDeviceCode(userId, rawUserCode, 'approved');
}

export function denyDeviceCode(userId: string, rawUserCode: string) {
  return decideDeviceCode(userId, rawUserCode, 'denied');
}

/** Polled by the CLI. Issues the token exactly once (approved -> consumed is atomic). */
export async function exchangeDeviceCode(deviceCode: string): Promise<Result<DeviceTokenResponse>> {
  const service = createServiceSupabase();
  const hash = sha256Hex(deviceCode);
  const { data: row, error } = await service
    .from('noesis_cli_device_codes')
    .select('id, status, user_id, expires_at')
    .eq('device_code_hash', hash)
    .maybeSingle();
  if (error) return internal();
  const expired = failResult(400, 'expired_token', 'Device code is invalid or expired.');
  if (!row) return expired;
  if (row.status === 'denied') {
    return failResult(400, 'access_denied', 'The request was denied.');
  }
  if (row.status === 'consumed' || row.status === 'expired') return expired;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await service.from('noesis_cli_device_codes').update({ status: 'expired' }).eq('id', row.id);
    return expired;
  }
  if (row.status === 'pending' || !row.user_id) {
    return failResult(400, 'authorization_pending', 'Waiting for approval.');
  }

  const { data: consumed, error: consumeError } = await service
    .from('noesis_cli_device_codes')
    .update({ status: 'consumed' })
    .eq('id', row.id)
    .eq('status', 'approved')
    .select('id')
    .maybeSingle();
  if (consumeError) return internal();
  if (!consumed) return expired; // lost a race with another poll

  const token = generateCliToken();
  const expiresAt = new Date(Date.now() + TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { error: insertError } = await service.from('noesis_cli_tokens').insert({
    user_id: row.user_id,
    name: 'Noesis CLI',
    token_prefix: token.slice(0, 8),
    token_hash: sha256Hex(token),
    scopes: [CLI_SCOPE],
    expires_at: expiresAt,
  });
  if (insertError) {
    // Let the CLI retry rather than burn the approval.
    await service.from('noesis_cli_device_codes').update({ status: 'approved' }).eq('id', row.id);
    return internal();
  }
  return okResult(DeviceTokenResponse.parse({ token, expiresAt }));
}

export async function listCliTokens(userId: string): Promise<Result<ListCliTokensResponse>> {
  const service = createServiceSupabase();
  const { data, error } = await service
    .from('noesis_cli_tokens')
    .select('id, name, token_prefix, scopes, created_at, last_used_at, expires_at, revoked_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error || !data) return internal();
  const iso = (v: string) => new Date(v).toISOString();
  return okResult({
    tokens: data.map((t) => ({
      id: t.id,
      name: t.name,
      prefix: t.token_prefix,
      scopes: t.scopes,
      createdAt: iso(t.created_at),
      lastUsedAt: t.last_used_at ? iso(t.last_used_at) : null,
      expiresAt: iso(t.expires_at),
      revokedAt: t.revoked_at ? iso(t.revoked_at) : null,
    })),
  });
}

export async function revokeCliToken(userId: string, id: string): Promise<Result<{ revoked: true }>> {
  const service = createServiceSupabase();
  const { data, error } = await service
    .from('noesis_cli_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', userId)
    .is('revoked_at', null)
    .select('id')
    .maybeSingle();
  if (error) return internal();
  if (!data) return failResult(404, 'not_found', 'Token not found.');
  return okResult({ revoked: true });
}

/** Revokes the token that authenticated the request (CLI logout). */
export async function revokeCurrentToken(userId: string, tokenId: string): Promise<Result<null>> {
  const service = createServiceSupabase();
  const { error } = await service
    .from('noesis_cli_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', tokenId)
    .eq('user_id', userId)
    .is('revoked_at', null);
  if (error) return internal();
  return okResult(null, 204);
}
