import 'server-only';
import { cache } from 'react';
import { requireUser } from '@noesis/auth';
import { isRlsPoolConfigured, withUserRls } from '@noesis/db/rls';
import { createServiceSupabase } from '@noesis/db/service';
import type { MemberRole } from '@noesis/shared';

export interface MemberWorkspace {
  id: string;
  name: string;
  slug: string;
  role: MemberRole;
}

/**
 * Lists the signed-in user's own workspaces. Uses `withUserRls` (`noesis_app` + `noesis.user_id`)
 * when `NOESIS_DATABASE_URL` is configured; otherwise queries via service role filtered strictly by `user.id`.
 */
export const listMyWorkspaces = cache(async (): Promise<MemberWorkspace[]> => {
  const user = await requireUser('/app');

  if (isRlsPoolConfigured()) {
    return withUserRls(user.id, async (client) => {
      const res = await client.query<{
        workspace_id: string;
        role: MemberRole;
        name: string;
        slug: string;
      }>(
        `select m.workspace_id, m.role, w.name, w.slug
         from public.noesis_workspace_members m
         join public.noesis_workspaces w on w.id = m.workspace_id
         where m.user_id = $1
         order by m.created_at asc`,
        [user.id],
      );
      return res.rows.map((r) => ({
        id: r.workspace_id,
        name: r.name,
        slug: r.slug,
        role: r.role,
      }));
    });
  }

  const service = createServiceSupabase();
  const { data, error } = await service
    .from('noesis_workspace_members')
    .select('workspace_id, role, noesis_workspaces(name, slug)')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true });
  if (error) throw new Error('Failed to load workspaces');
  const out: MemberWorkspace[] = [];
  for (const row of data ?? []) {
    const ws = row.noesis_workspaces;
    if (ws) out.push({ id: row.workspace_id, name: ws.name, slug: ws.slug, role: row.role });
  }
  return out;
});
