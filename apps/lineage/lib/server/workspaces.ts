import { cache } from 'react';
import { requireUser } from '@noesis/auth';
import { withUserRls } from '@noesis/db/rls';
import type { MemberRole } from '@noesis/shared';

export interface MemberWorkspace {
  id: string;
  name: string;
  slug: string;
  role: MemberRole;
}

/** The signed-in user's workspaces, read through `withUserRls` (`noesis_app` + `noesis.user_id`). */
export const listMyWorkspaces = cache(async (): Promise<MemberWorkspace[]> => {
  const user = await requireUser('/w');
  return withUserRls(user.id, async (client) => {
    const res = await client.query<{ workspace_id: string; role: MemberRole; name: string; slug: string }>(
      `select m.workspace_id, m.role, w.name, w.slug
         from public.noesis_workspace_members m
         join public.noesis_workspaces w on w.id = m.workspace_id
        where m.user_id = $1
        order by m.created_at asc`,
      [user.id],
    );
    return res.rows.map((r) => ({ id: r.workspace_id, name: r.name, slug: r.slug, role: r.role }));
  });
});
