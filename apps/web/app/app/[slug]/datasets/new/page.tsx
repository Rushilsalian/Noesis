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
  // The pickers navigate to this same route with new search params; Next.js keeps the client
  // component mounted, and DatasetEditor loads once on mount. Keying on the params remounts it
  // so each step (datasource, then table) actually loads.
  const stepKey = [datasource.success ? datasource.data : '', first(sp.schema) ?? '', first(sp.table) ?? ''].join('|');
  return (
    <DatasetEditor
      key={stepKey}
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
