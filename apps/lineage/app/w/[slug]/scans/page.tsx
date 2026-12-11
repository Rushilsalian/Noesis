import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { requireUser } from '@noesis/auth';
import { createDefaultScanPorts, listScans } from '@noesis/lineage-server';
import { ScansPanel } from '../../../../components/scans/scans-panel';
import { loadEntitlement } from '../../../../lib/server/entitlement';
import { listMyWorkspaces } from '../../../../lib/server/workspaces';

export const metadata: Metadata = { title: 'Scans', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function ScansPage({ params }: { params: Promise<{ slug: string }> }): Promise<ReactNode> {
  const { slug } = await params;
  const user = await requireUser(`/w/${slug}/scans`);
  const workspace = (await listMyWorkspaces()).find((w) => w.slug === slug);
  if (!workspace) notFound();
  const [entitlement, listed] = await Promise.all([
    loadEntitlement(user.id, workspace.id),
    listScans(createDefaultScanPorts(), user.id, workspace.id),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-h2 text-foreground">Scans</h2>
        <p className="mt-1 text-small text-muted-foreground">
          {workspace.name}. Stored scans are kept for {entitlement.limits.retentionDays} days on this plan.
        </p>
      </div>
      <ScansPanel
        workspaceId={workspace.id}
        slug={slug}
        canEdit={workspace.role !== 'viewer'}
        scans={listed.ok ? listed.body.scans : []}
        storedCompare={entitlement.limits.storedCompare}
        usage={{
          hostedUsed: entitlement.usage.hostedScansThisMonth,
          hostedLimit: entitlement.limits.hostedScansPerMonth,
          storedUsed: entitlement.usage.storedScans,
          storedLimit: entitlement.limits.storedScans,
        }}
      />
    </div>
  );
}
