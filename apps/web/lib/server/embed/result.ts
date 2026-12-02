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
  | { ok: false; status: number; code: ApiErrorCode; message: string; details?: Detail[] };

export const ok = <T>(body: T, status = 200): EResult<T> => ({ ok: true, status, body });

const FIXED: Partial<Record<ApiErrorCode, { status: number; message: string }>> = {
  ...EMBED_ERRORS,
  not_found: { status: 404, message: 'Not found.' },
  forbidden: { status: 403, message: 'You do not have permission to do this.' },
  validation_failed: { status: 400, message: 'Invalid request.' },
  internal: { status: 500, message: 'Something went wrong.' },
  slug_taken: { status: 409, message: 'This slug is already in use.' },
  rate_limited: { status: 429, message: 'Too many requests. Try again shortly.' },
};

/** Typed failure with the fixed status and message for the code. */
export function fail(code: ApiErrorCode, details?: Detail[]): EResult<never> {
  const f = FIXED[code] ?? { status: 500, message: 'Something went wrong.' };
  return { ok: false, status: f.status, code, message: f.message, ...(details ? { details } : {}) };
}

export function engineFail(e: unknown): EResult<never> {
  if (e instanceof QueryEngineError) return fail(e.code, e.details.length ? e.details : undefined);
  return fail('internal');
}

export function respond<T>(r: EResult<T>, requestId: string): Response {
  if (!r.ok) return jsonError(r.status, r.code, r.message, requestId, r.details);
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
