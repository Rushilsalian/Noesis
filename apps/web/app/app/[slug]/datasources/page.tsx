import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { DatasourcesList } from '../../../../components/console/datasources-list';
import { getWorkspaceContext } from '../workspace-context';

export const metadata: Metadata = { title: 'Datasources' };

export default async function DatasourcesPage({ params }: { params: Promise<{ slug: string }> }) {
  const ws = await getWorkspaceContext(params);
  // The datasource routes are editor-only (spec section 6); viewers use datasets and dashboards.
  if (!ws.editable) redirect(`/app/${ws.slug}/datasets`);
  return <DatasourcesList slug={ws.slug} workspaceId={ws.workspaceId} editable={ws.editable} />;
}
