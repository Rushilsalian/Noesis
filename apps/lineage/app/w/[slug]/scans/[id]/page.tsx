import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { requireUser } from '@noesis/auth';
import { createDefaultScanPorts, getScan } from '@noesis/lineage-server';
import { z } from 'zod';
import { SharedLineageLoader } from '../../../../s/[slug]/shared-lineage-loader';
import { scanErrorText } from '../../../../../lib/client/scan-driver';
import { listMyWorkspaces } from '../../../../../lib/server/workspaces';

export const metadata: Metadata = { title: 'Scan', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/**
 * One stored scan. The signed URL (valid 5 minutes) is minted per request under RLS; non-members and expired scans
 * are a 404. The viewer takes the whole window, above the workspace chrome.
 */
export default async function ScanPage({ params }: { params: Promise<{ slug: string; id: string }> }): Promise<ReactNode> {
  const { slug, id } = await params;
  const user = await requireUser(`/w/${slug}/scans/${id}`);
  const parsedId = z.uuid().safeParse(id);
  const workspace = (await listMyWorkspaces()).find((w) => w.slug === slug);
  if (!parsedId.success || !workspace) notFound();
  const res = await getScan(createDefaultScanPorts(), user.id, parsedId.data);
  if (!res.ok || res.body.scan.workspaceId !== workspace.id) notFound();
  const { scan, downloadUrl } = res.body;

  if (scan.status !== 'ready' || !downloadUrl) {
    return (
      <div className="space-y-3">
        <h2 className="text-h2 text-foreground">{scan.label}</h2>
        <p role="status" className="text-small text-muted-foreground">
          {scan.status === 'failed'
            ? scanErrorText(scan.errorCode)
            : scan.status === 'uploading'
              ? 'The file for this import has not been uploaded yet.'
              : 'This scan is still running. It opens here when it is ready.'}
        </p>
        <Link className="text-small underline" href={`/w/${slug}/scans`}>
          Back to scans
        </Link>
      </div>
    );
  }
  return (
    <div className="fixed inset-0 z-40 bg-background">
      <SharedLineageLoader title={scan.label} downloadUrl={downloadUrl} />
    </div>
  );
}
