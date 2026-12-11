import { EMBED_ERRORS, type ApiErrorCode, type MemberRole } from '@noesis/shared';
import { jsonError, jsonOk } from '@noesis/lineage-server/http';
import type { Db } from './db';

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
      retryAfterS?: number;
    };

export const ok = <T>(body: T, status = 200): EResult<T> => ({ ok: true, status, body });

const FIXED: Partial<Record<ApiErrorCode, { status: number; message: string }>> = {
  ...EMBED_ERRORS,
  not_found: { status: 404, message: 'Not found.' },
  forbidden: { status: 403, message: 'You do not have permission to do this.' },
  validation_failed: { status: 400, message: 'Invalid request.' },
  internal: { status: 500, message: 'Something went wrong.' },
  unsupported_media_type: { status: 415, message: 'Content-Type must be application/json.' },
  payload_too_large: { status: 413, message: 'The request is too large.' },
  billing_unconfigured: { status: 503, message: 'Billing is not configured on this environment.' },
  email_unconfigured: { status: 503, message: 'Email delivery is not configured on this environment.' },
  duplicate_utr: { status: 409, message: 'This UTR reference has already been submitted.' },
};

/** Typed failure with the fixed status and message for the code. */
export function fail(code: ApiErrorCode, details?: Detail[]): EResult<never> {
  const f = FIXED[code] ?? { status: 500, message: 'Something went wrong.' };
  return { ok: false, status: f.status, code, message: f.message, ...(details ? { details } : {}) };
}

export function respond<T>(r: EResult<T>, requestId: string): Response {
  if (!r.ok) {
    const res = jsonError(r.status, r.code, r.message, requestId, r.details);
    if (r.retryAfterS !== undefined) res.headers.set('Retry-After', String(Math.max(1, Math.ceil(r.retryAfterS))));
    return res;
  }
  return jsonOk(r.body, r.status, requestId);
}

const RANK: Record<MemberRole, number> = { owner: 0, admin: 1, editor: 2, viewer: 3 };

type Access =
  | { ok: true; role: MemberRole }
  | { ok: false; reason: 'not_member' | 'forbidden' | 'error' };

/**
 * Explicit membership check through the service client (it bypasses RLS):
 * `noesis_workspace_members` by (workspace_id, user_id).
 */
async function checkAccess(db: Db, userId: string, workspaceId: string, min: MemberRole): Promise<Access> {
  const { data, error } = await db
    .from('noesis_workspace_members')
    .select('role')
    .eq('workspace_id', workspaceId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return { ok: false, reason: 'error' };
  const role = (data as { role?: MemberRole } | null)?.role;
  if (!role || !(role in RANK)) return { ok: false, reason: 'not_member' };
  return RANK[role] <= RANK[min] ? { ok: true, role } : { ok: false, reason: 'forbidden' };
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
