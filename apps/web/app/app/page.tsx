import { redirect } from 'next/navigation';
import { listMyWorkspaces } from '../../components/workspaces';

export default async function ConsoleIndex() {
  const workspaces = await listMyWorkspaces();
  const first = workspaces[0];
  if (!first) redirect('/app/new');
  redirect(`/app/${first.slug}`);
}
