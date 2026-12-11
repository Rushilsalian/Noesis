import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { requireUser } from '@noesis/auth';
import { LINEAGE_PLAN_DEFINITIONS } from '@noesis/shared';
import { PlanTable } from '../../../../components/plan-table';
import { UsageMeters } from '../../../../components/usage-meters';
import { loadLineageBillingView } from '../../../../lib/server/billing-view';
import { listMyWorkspaces } from '../../../../lib/server/workspaces';
import { BillingPanel } from './billing-panel';

export const metadata: Metadata = { title: 'Billing and plan', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const dateFmt = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });

export default async function WorkspaceBillingPage({ params }: { params: Promise<{ slug: string }> }): Promise<ReactNode> {
  const { slug } = await params;
  const user = await requireUser(`/w/${slug}/billing`);
  const workspace = (await listMyWorkspaces()).find((w) => w.slug === slug);
  if (!workspace) notFound();

  const canManage = workspace.role === 'owner' || workspace.role === 'admin';
  const view = await loadLineageBillingView(user.id, workspace.id);
  const { entitlement } = view;
  const def = LINEAGE_PLAN_DEFINITIONS[entitlement.plan];

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-h2 text-foreground">Billing and plan</h2>
        <p className="mt-1 text-small text-muted-foreground">
          {workspace.name}. The CLI, MCP server and VS Code extension are free and open source on every plan.
        </p>
      </div>

      <section aria-labelledby="current-plan" className="space-y-3 rounded-lg border bg-card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 id="current-plan" className="text-base font-semibold text-foreground">
            {def.name}
            {def.monthlyInr > 0 ? ` (₹${def.monthlyInr.toLocaleString('en-IN')}/month)` : ''}
          </h3>
          <span className="rounded-sm border px-2 py-0.5 text-xs text-muted-foreground">
            {entitlement.status === 'free' ? 'free' : entitlement.status}
          </span>
        </div>
        {entitlement.currentPeriodEnd ? (
          <p className="text-small text-muted-foreground">
            {entitlement.status === 'grace' ? 'Paid period ended ' : 'Current period ends '}
            {dateFmt.format(new Date(entitlement.currentPeriodEnd))}.
            {entitlement.status === 'grace' ? ' Renew soon to keep paid limits.' : ''}
          </p>
        ) : null}
        {entitlement.status === 'expired' ? (
          <p role="status" className="text-small text-muted-foreground">
            Your paid plan has ended, so this workspace is on the free plan. Nothing was deleted; new scans and
            datasources are blocked while usage is over the free limits.
          </p>
        ) : null}
        <UsageMeters entitlement={entitlement} />
      </section>

      {canManage ? (
        <BillingPanel
          workspaceId={workspace.id}
          currentPlan={entitlement.plan}
          currentStatus={entitlement.status}
          upiConfigured={view.upiConfigured}
          mailConfigured={view.mailConfigured}
          requests={view.requests}
        />
      ) : (
        <p role="note" className="rounded-lg border bg-card p-4 text-small text-muted-foreground">
          Only workspace owners and admins can upgrade, renew or view payments.
        </p>
      )}

      <section aria-labelledby="compare-plans" className="space-y-3">
        <h3 id="compare-plans" className="text-base font-semibold text-foreground">
          Compare plans
        </h3>
        <PlanTable highlight={entitlement.plan} />
      </section>
    </div>
  );
}
