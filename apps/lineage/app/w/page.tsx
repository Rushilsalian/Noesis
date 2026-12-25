import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { listMyWorkspaces } from '../../lib/server/workspaces';

export const metadata: Metadata = { title: 'Workspaces', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/** Picker: first run goes to workspace creation (spec D9), otherwise to the first workspace. */
export default async function WorkspacesIndex() {
  const workspaces = await listMyWorkspaces();
  const first = workspaces[0];
  if (!first) redirect('/w/new');
  redirect(`/w/${first.slug}`);
}
