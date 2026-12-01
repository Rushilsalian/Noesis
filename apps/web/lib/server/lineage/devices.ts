import { createServiceSupabase } from '@noesis/db/service';
import { DeviceStartResponse, DeviceTokenResponse } from '@noesis/shared';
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
import type { CliTokenSummary } from './schemas';

export const DEVICE_TTL_SECONDS = 600;
export const TOKEN_TTL_DAYS = 90;
const START_PER_IP_PER_HOUR = 10;
const GLOBAL_PENDING_CAP = 2000;
const APPROVE_PER_USER_PER_10_MIN = 10;

const internal = () => failResult(500, 'internal', 'Something went wrong.');

/** Client IP from the platform proxy headers. Only ever used hashed. */
export function clientIpHash(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const ip = forwarded || request.headers.get('x-real-ip') || 'unknown';
  return sha256Hex(`ip:${ip}`);
}

export async function startDeviceFlow(
  ipHash: string,
  origin: string,
): Promise<Result<DeviceStartResponse>> {
  if (!allow(`device-start:${ipHash}`, START_PER_IP_PER_HOUR, 60 * 60 * 1000)) {
    return failResult(429, 'rate_limited', 'Too many requests. Try again later.');
  }
  const service = createServiceSupabase();
  const nowIso = new Date().toISOString();

  const pending = await service
    .from('noesis_cli_device_codes')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending')
    .gt('expires_at', nowIso);
  if (pending.error) return internal();
  if ((pending.count ?? 0) >= GLOBAL_PENDING_CAP) {
    return failResult(429, 'rate_limited', 'Too many requests. Try again later.');
  }

  const deviceCode = generateDeviceCode();
  const expiresAt = new Date(Date.now() + DEVICE_TTL_SECONDS * 1000).toISOString();
  // user_code is unique only while pending, so a collision is retried with a fresh code.
  for (let attempt = 0; attempt < 5; attempt++) {
    const userCode = generateUserCode();
    const { error } = await service.from('noesis_cli_device_codes').insert({
      device_code_hash: sha256Hex(deviceCode),
      user_code: userCode,
      expires_at: expiresAt,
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

/** Binds a pending, unexpired user code to the signed-in user. */
export async function approveDeviceCode(
  userId: string,
  rawUserCode: string,
): Promise<Result<{ approved: true }>> {
  if (!allow(`device-approve:${userId}`, APPROVE_PER_USER_PER_10_MIN, 10 * 60 * 1000)) {
    return failResult(429, 'rate_limited', 'Too many attempts. Try again later.');
  }
  const userCode = normaliseUserCode(rawUserCode);
  if (!userCode) return failResult(404, 'not_found', 'Code not found or expired.');

  const service = createServiceSupabase();
  const now = new Date().toISOString();
  const { data, error } = await service
    .from('noesis_cli_device_codes')
    .update({ status: 'approved', user_id: userId, approved_at: now })
    .eq('user_code', userCode)
    .eq('status', 'pending')
    .gt('expires_at', now)
    .select('id')
    .maybeSingle();
  if (error) return internal();
  if (!data) return failResult(404, 'not_found', 'Code not found or expired.');
  return okResult({ approved: true });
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

export async function listCliTokens(userId: string): Promise<Result<{ tokens: CliTokenSummary[] }>> {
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
