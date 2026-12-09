import { redirect } from 'next/navigation';
import { listMyWorkspaces } from '../../lib/server/workspaces-query';

export default async function ConsoleIndex({
  searchParams,
}: {
  searchParams: Promise<{ upgrade?: string | string[] }>;
}) {
  const sp = await searchParams;
  const upgrade = Array.isArray(sp.upgrade) ? sp.upgrade[0] : sp.upgrade;
  const workspaces = await listMyWorkspaces();
  const first = workspaces[0];
  if (!first) redirect('/app/new');
  if (upgrade) {
    redirect(`/app/${first.slug}/settings/billing?upgrade=${encodeURIComponent(upgrade)}`);
  }
  redirect(`/app/${first.slug}`);
}
