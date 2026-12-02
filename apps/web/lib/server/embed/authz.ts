import type { MemberRole } from '@noesis/shared';
import type { Db } from '../db';

const RANK: Record<MemberRole, number> = { owner: 0, admin: 1, editor: 2, viewer: 3 };

export function hasRole(role: MemberRole, min: MemberRole): boolean {
  return RANK[role] <= RANK[min];
}

export type Access =
  | { ok: true; role: MemberRole }
  | { ok: false; reason: 'not_member' | 'forbidden' | 'error' };

/**
 * Explicit membership check through the service client (it bypasses RLS):
 * `noesis_workspace_members` by (workspace_id, user_id). Non-members and insufficient roles
 * are distinguished so routes can answer 404 vs 403; lookup failures are reported as 'error'.
 */
export async function checkAccess(
  db: Db,
  userId: string,
  workspaceId: string,
  min: MemberRole,
): Promise<Access> {
  const { data, error } = await db
    .from('noesis_workspace_members')
    .select('role')
    .eq('workspace_id', workspaceId)
    .eq('user_id', userId)
    .maybeSingle();
  // A database error is not "not a member": surface it as a server error.
  if (error) return { ok: false, reason: 'error' };
  const role = (data as { role?: MemberRole } | null)?.role;
  if (!role || !(role in RANK)) return { ok: false, reason: 'not_member' };
  return hasRole(role, min) ? { ok: true, role } : { ok: false, reason: 'forbidden' };
}
