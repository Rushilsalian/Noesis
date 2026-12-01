import { createServerSupabase } from '@noesis/db/server';

export interface MemberWorkspace {
  id: string;
  name: string;
  slug: string;
  role: string;
}

/** Lists the signed-in user's workspaces via the session client (RLS applies). */
export async function listMyWorkspaces(): Promise<MemberWorkspace[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from('noesis_workspace_members')
    .select('workspace_id, role, noesis_workspaces(name, slug)')
    .order('created_at', { ascending: true });
  if (error) throw new Error('Failed to load workspaces');
  const out: MemberWorkspace[] = [];
  for (const row of data ?? []) {
    const ws = row.noesis_workspaces;
    if (ws) out.push({ id: row.workspace_id, name: ws.name, slug: ws.slug, role: row.role });
  }
  return out;
}
