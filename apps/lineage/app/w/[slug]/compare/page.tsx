import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { requireUser } from '@noesis/auth';
import { z } from 'zod';
import { StoredCompare } from '../../../../components/scans/stored-compare';
import { loadEntitlement } from '../../../../lib/server/entitlement';
import { listMyWorkspaces } from '../../../../lib/server/workspaces';

export const metadata: Metadata = { title: 'Compare stored scans', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function StoredComparePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ a?: string; b?: string }>;
}): Promise<ReactNode> {
  const { slug } = await params;
  const { a, b } = await searchParams;
  const user = await requireUser(`/w/${slug}/compare`);
  const workspace = (await listMyWorkspaces()).find((w) => w.slug === slug);
  if (!workspace) notFound();
  const entitlement = await loadEntitlement(user.id, workspace.id);
  const ids = z.object({ a: z.uuid(), b: z.uuid() }).safeParse({ a, b });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-h2 text-foreground">Compare stored scans</h2>
        <p className="mt-1 text-small text-muted-foreground">
          {workspace.name}.{' '}
          <Link className="underline" href={`/w/${slug}/scans`}>
            Pick two scans
          </Link>{' '}
          from the list.
        </p>
      </div>
      {!entitlement.limits.storedCompare ? (
        <p role="note" className="rounded-lg border bg-card p-4 text-small text-muted-foreground">
          Comparing stored scans is part of the paid plans.{' '}
          <Link className="underline" href={`/w/${slug}/billing`}>
            See plans
          </Link>
          . Comparing two local files stays free on the{' '}
          <Link className="underline" href="/compare">
            Compare page
          </Link>
          .
        </p>
      ) : ids.success ? (
        <StoredCompare workspaceId={workspace.id} a={ids.data.a} b={ids.data.b} />
      ) : (
        <p className="text-small text-muted-foreground">Select two ready scans on the scans page to compare them.</p>
      )}
    </div>
  );
}
