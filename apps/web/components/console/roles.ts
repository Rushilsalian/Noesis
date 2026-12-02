import type { MemberRole } from '@noesis/shared';

/** Roles that see edit controls (the server enforces roles on every write anyway). */
export function canEdit(role: MemberRole | string): boolean {
  return role === 'owner' || role === 'admin' || role === 'editor';
}
