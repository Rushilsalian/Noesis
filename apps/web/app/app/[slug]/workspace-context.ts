import { notFound } from 'next/navigation';
import { canEdit } from '../../../components/console/roles';
import { listMyWorkspaces } from '../../../lib/server/workspaces-query';

export interface WorkspaceContext {
  slug: string;
  workspaceId: string;
  name: string;
  role: string;
  editable: boolean;
}

/** Resolves the current workspace for a page (RLS limits the list to the user's memberships). */
export async function getWorkspaceContext(params: Promise<{ slug: string }>): Promise<WorkspaceContext> {
  const { slug } = await params;
  const ws = (await listMyWorkspaces()).find((w) => w.slug === slug);
  if (!ws) notFound();
  return { slug, workspaceId: ws.id, name: ws.name, role: ws.role, editable: canEdit(ws.role) };
}
