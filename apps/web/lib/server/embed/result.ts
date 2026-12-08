import { EMBED_ERRORS, type ApiErrorCode, type MemberRole } from '@noesis/shared';
import { QueryEngineError } from '@noesis/query-engine';
import { jsonError, jsonOk } from '../http';
import { checkAccess } from './authz';
import type { Db } from '../db';

export interface Detail {
  path: string;
  message: string;
}

export type EResult<T> =
  | { ok: true; status: number; body: T }
  | {
      ok: false;
      status: number;
      code: ApiErrorCode;
      message: string;
      details?: Detail[];
      /** Seconds for the `Retry-After` header (429 responses). */
      retryAfterS?: number;
    };

export const ok = <T>(body: T, status = 200): EResult<T> => ({ ok: true, status, body });

const FIXED: Partial<Record<ApiErrorCode, { status: number; message: string }>> = {
  ...EMBED_ERRORS,
  not_found: { status: 404, message: 'Not found.' },
  forbidden: { status: 403, message: 'You do not have permission to do this.' },
  validation_failed: { status: 400, message: 'Invalid request.' },
  internal: { status: 500, message: 'Something went wrong.' },
  slug_taken: { status: 409, message: 'This slug is already in use.' },
  rate_limited: { status: 429, message: 'Too many requests. Try again shortly.' },
  expired_token: { status: 401, message: 'The embed token has expired' },
  unsupported_media_type: { status: 415, message: 'Content-Type must be application/json.' },
  payload_too_large: { status: 413, message: 'The request is too large.' },
  plan_limit_exceeded: { status: 403, message: 'Workspace plan limit reached. Upgrade to continue.' },
  billing_unconfigured: { status: 503, message: 'Billing is not configured on this environment.' },
  invalid_signature: { status: 401, message: 'Invalid webhook signature.' },
  ai_unconfigured: { status: 503, message: 'AI dashboard generation is not configured on this environment.' },
  ai_generation_failed: { status: 422, message: 'Could not generate a valid dashboard from that prompt.' },
  email_unconfigured: { status: 503, message: 'Email delivery is not configured on this environment.' },
  duplicate_utr: { status: 409, message: 'This UTR reference has already been submitted.' },
};

/** Typed failure with the fixed status and message for the code. */
export function fail(code: ApiErrorCode, details?: Detail[]): EResult<never> {
  const f = FIXED[code] ?? { status: 500, message: 'Something went wrong.' };
  return { ok: false, status: f.status, code, message: f.message, ...(details ? { details } : {}) };
}

/** 429 with `Retry-After`. Also used when the limiter is unavailable (fail closed). */
export function rateLimited(retryAfterS: number): EResult<never> {
  return { ok: false, status: 429, code: 'rate_limited', message: FIXED.rate_limited?.message ?? 'Too many requests.', retryAfterS };
}

export function engineFail(e: unknown): EResult<never> {
  if (e instanceof QueryEngineError) return fail(e.code, e.details.length ? e.details : undefined);
  return fail('internal');
}

export function respond<T>(r: EResult<T>, requestId: string): Response {
  if (!r.ok) {
    const res = jsonError(r.status, r.code, r.message, requestId, r.details);
    if (r.retryAfterS !== undefined) res.headers.set('Retry-After', String(Math.max(1, Math.ceil(r.retryAfterS))));
    return res;
  }
  if (r.status === 204) {
    return new Response(null, {
      status: 204,
      headers: { 'Cache-Control': 'no-store', 'x-request-id': requestId },
    });
  }
  return jsonOk(r.body, r.status, requestId);
}

/** Non-members get 404 (no existence leak); members below the needed role get 403. */
export async function requireRole(
  db: Db,
  userId: string,
  workspaceId: string,
  min: MemberRole,
): Promise<{ ok: true; role: MemberRole } | { ok: false; result: EResult<never> }> {
  const a = await checkAccess(db, userId, workspaceId, min);
  if (a.ok) return a;
  const code = a.reason === 'not_member' ? 'not_found' : a.reason === 'forbidden' ? 'forbidden' : 'internal';
  return { ok: false, result: fail(code) };
}
