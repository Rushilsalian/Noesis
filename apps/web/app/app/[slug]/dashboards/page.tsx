import type { Metadata } from 'next';
import { DashboardsList } from '../../../../components/console/dashboards-list';
import { getWorkspaceContext } from '../workspace-context';

export const metadata: Metadata = { title: 'Dashboards' };

export default async function DashboardsPage({ params }: { params: Promise<{ slug: string }> }) {
  const ws = await getWorkspaceContext(params);
  return <DashboardsList slug={ws.slug} workspaceId={ws.workspaceId} editable={ws.editable} />;
}
