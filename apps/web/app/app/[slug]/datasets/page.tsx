import type { Metadata } from 'next';
import { DatasetsList } from '../../../../components/console/datasets-list';
import { getWorkspaceContext } from '../workspace-context';

export const metadata: Metadata = { title: 'Datasets' };

export default async function DatasetsPage({ params }: { params: Promise<{ slug: string }> }) {
  const ws = await getWorkspaceContext(params);
  return <DatasetsList slug={ws.slug} workspaceId={ws.workspaceId} editable={ws.editable} />;
}
