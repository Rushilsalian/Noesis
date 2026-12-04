import Link from 'next/link';
import { notFound } from 'next/navigation';
import { listMyWorkspaces } from '../../../lib/server/workspaces-query';

export default async function WorkspacePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const workspace = (await listMyWorkspaces()).find((w) => w.slug === slug);
  if (!workspace) notFound();
  return (
    <section className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-3 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Your workspace is ready</h1>
      <p className="text-muted-foreground">
        {workspace.name} is ready for Embed. Connect a datasource, define a dataset, then build a dashboard.
      </p>
      <ul className="flex flex-wrap justify-center gap-3 text-sm" data-testid="workspace-quick-links">
        <li>
          <Link className="underline" href={`/app/${slug}/datasources`}>
            Datasources
          </Link>
        </li>
        <li>
          <Link className="underline" href={`/app/${slug}/datasets`}>
            Datasets
          </Link>
        </li>
        <li>
          <Link className="underline" href={`/app/${slug}/dashboards`}>
            Dashboards
          </Link>
        </li>
      </ul>
    </section>
  );
}
