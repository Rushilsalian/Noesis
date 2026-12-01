import type { Database } from '@noesis/db/types';
import { Workspace } from '@noesis/shared';

export type WorkspaceRow = Pick<
  Database['public']['Tables']['noesis_workspaces']['Row'],
  'id' | 'name' | 'slug' | 'plan' | 'created_at'
>;

export function rowToWorkspace(row: WorkspaceRow): Workspace {
  return Workspace.parse({
    id: row.id,
    name: row.name,
    slug: row.slug,
    plan: row.plan,
    createdAt: new Date(row.created_at).toISOString(),
  });
}

export type PgErrorAction =
  | { kind: 'conflict_check' }
  | { kind: 'limit_check' }
  | { kind: 'validation' }
  | { kind: 'internal' };

/** Maps a Postgres error from noesis_create_workspace to a handler action. */
export function classifyPgError(error: { code?: string; message?: string }): PgErrorAction {
  switch (error.code) {
    case '23505':
      return { kind: 'conflict_check' };
    case 'P0001':
      return error.message === 'noesis_workspace_limit'
        ? { kind: 'limit_check' }
        : { kind: 'internal' };
    case '23514':
      return { kind: 'validation' };
    default:
      return { kind: 'internal' };
  }
}
