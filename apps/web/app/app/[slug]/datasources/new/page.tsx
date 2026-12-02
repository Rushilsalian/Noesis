import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { DatasourceForm } from '../../../../../components/console/datasource-form';
import { getWorkspaceContext } from '../../workspace-context';

export const metadata: Metadata = { title: 'New datasource' };

export default async function NewDatasourcePage({ params }: { params: Promise<{ slug: string }> }) {
  const ws = await getWorkspaceContext(params);
  if (!ws.editable) redirect(`/app/${ws.slug}/datasources`);
  return <DatasourceForm slug={ws.slug} workspaceId={ws.workspaceId} />;
}
