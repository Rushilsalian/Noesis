import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { DashboardBuilder } from '../../../../../components/console/dashboard-builder';
import { getWorkspaceContext } from '../../workspace-context';
import { loadBuilderData } from '../builder-data';

export const metadata: Metadata = { title: 'Dashboard builder' };

export default async function DashboardBuilderPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const ws = await getWorkspaceContext(params);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  // Viewers have no edit controls; send them to the read-only view.
  if (!ws.editable) redirect(`/app/${ws.slug}/dashboards/${id}/view`);
  const initial = await loadBuilderData(ws, id);
  return (
    <DashboardBuilder
      slug={ws.slug}
      workspaceId={ws.workspaceId}
      dashboardId={id}
      editable
      {...(initial ? { initial } : {})}
    />
  );
}
