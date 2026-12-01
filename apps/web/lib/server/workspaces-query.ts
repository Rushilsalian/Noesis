import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@noesis/db/server';
import type { MemberRole } from '@noesis/shared';

export interface MemberWorkspace {
  id: string;
  name: string;
  slug: string;
  role: MemberRole;
}

/**
 * Lists the signed-in user's own workspaces via the session client (RLS applies).
 * RLS also exposes other members' rows in shared workspaces, so filter by user_id.
 * Memoised per request (called from layout and page).
 */
export const listMyWorkspaces = cache(async (): Promise<MemberWorkspace[]> => {
  const supabase = await createServerSupabase();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) redirect('/sign-in?next=/app');
  const { data, error } = await supabase
    .from('noesis_workspace_members')
    .select('workspace_id, role, noesis_workspaces(name, slug)')
    .eq('user_id', userData.user.id)
    .order('created_at', { ascending: true });
  if (error) throw new Error('Failed to load workspaces');
  const out: MemberWorkspace[] = [];
  for (const row of data ?? []) {
    const ws = row.noesis_workspaces;
    if (ws) out.push({ id: row.workspace_id, name: ws.name, slug: ws.slug, role: row.role });
  }
  return out;
});
