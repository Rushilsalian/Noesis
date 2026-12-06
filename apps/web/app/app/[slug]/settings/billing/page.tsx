import type { Metadata } from 'next';
import { BillingSettings } from '../../../../../components/console/billing-settings';
import { getWorkspaceContext } from '../../workspace-context';

export const metadata: Metadata = { title: 'Billing & usage' };

export default async function BillingSettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const ws = await getWorkspaceContext(params);
  return <BillingSettings workspaceId={ws.workspaceId} role={ws.role} />;
}

