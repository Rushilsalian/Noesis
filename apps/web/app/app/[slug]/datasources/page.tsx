import type { Metadata } from 'next';
import { DatasourcesList } from '../../../../components/console/datasources-list';
import { getWorkspaceContext } from '../workspace-context';

export const metadata: Metadata = { title: 'Datasources' };

export default async function DatasourcesPage({ params }: { params: Promise<{ slug: string }> }) {
  const ws = await getWorkspaceContext(params);
  return <DatasourcesList slug={ws.slug} workspaceId={ws.workspaceId} editable={ws.editable} />;
}
