import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { DatasetEditor } from '../../../../../components/console/dataset-editor';
import { getWorkspaceContext } from '../../workspace-context';

export const metadata: Metadata = { title: 'Dataset' };

export default async function DatasetPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const ws = await getWorkspaceContext(params);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  return <DatasetEditor slug={ws.slug} workspaceId={ws.workspaceId} editable={ws.editable} datasetId={id} />;
}
