import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { DatasourceDetail } from '../../../../../components/console/datasource-detail';
import { getWorkspaceContext } from '../../workspace-context';

export const metadata: Metadata = { title: 'Datasource' };

export default async function DatasourcePage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const ws = await getWorkspaceContext(params);
  if (!ws.editable) redirect(`/app/${ws.slug}/datasets`);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  return <DatasourceDetail slug={ws.slug} datasourceId={id} editable={ws.editable} />;
}
