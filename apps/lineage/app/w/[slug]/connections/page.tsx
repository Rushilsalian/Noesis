import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { requireUser } from '@noesis/auth';
import { ConnectionsPanel } from '../../../../components/connections/connections-panel';
import { loadEntitlement } from '../../../../lib/server/entitlement';
import { listMyWorkspaces } from '../../../../lib/server/workspaces';

export const metadata: Metadata = { title: 'Connections', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function ConnectionsPage({ params }: { params: Promise<{ slug: string }> }): Promise<ReactNode> {
  const { slug } = await params;
  const user = await requireUser(`/w/${slug}/connections`);
  const workspace = (await listMyWorkspaces()).find((w) => w.slug === slug);
  if (!workspace) notFound();
  const entitlement = await loadEntitlement(user.id, workspace.id);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-h2 text-foreground">Connections</h2>
        <p className="mt-1 text-small text-muted-foreground">
          {workspace.name}. Connections are used by hosted scans. Prefer the free CLI if your database must stay private.
        </p>
      </div>
      <ConnectionsPanel
        workspaceId={workspace.id}
        slug={slug}
        canEdit={workspace.role !== 'viewer'}
        canAcceptWrite={workspace.role === 'owner' || workspace.role === 'admin'}
        limit={{ used: entitlement.usage.datasources, limit: entitlement.limits.datasources }}
      />
    </div>
  );
}
