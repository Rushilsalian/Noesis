import { notFound } from 'next/navigation';
import { listMyWorkspaces } from '../../../lib/server/workspaces-query';

export default async function WorkspacePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const workspace = (await listMyWorkspaces()).find((w) => w.slug === slug);
  if (!workspace) notFound();
  return (
    <section className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-2 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Your workspace is ready</h1>
      <p className="text-muted">
        {workspace.name} is empty for now. Datasources and dashboards are coming soon.
      </p>
    </section>
  );
}
