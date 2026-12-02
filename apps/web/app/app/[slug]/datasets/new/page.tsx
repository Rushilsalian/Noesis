import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { DatasetEditor } from '../../../../../components/console/dataset-editor';
import { getWorkspaceContext } from '../../workspace-context';

export const metadata: Metadata = { title: 'New dataset' };

const first = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

export default async function NewDatasetPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ws = await getWorkspaceContext(params);
  if (!ws.editable) redirect(`/app/${ws.slug}/datasets`);
  const sp = await searchParams;
  const datasource = z.uuid().safeParse(first(sp.datasource));
  return (
    <DatasetEditor
      slug={ws.slug}
      workspaceId={ws.workspaceId}
      editable={ws.editable}
      initial={{
        ...(datasource.success ? { datasourceId: datasource.data } : {}),
        ...(first(sp.schema) ? { schema: first(sp.schema) } : {}),
        ...(first(sp.table) ? { table: first(sp.table) } : {}),
      }}
    />
  );
}
