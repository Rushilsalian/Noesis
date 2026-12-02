import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { DashboardBuilder } from '../../../../../../components/console/dashboard-builder';
import { getWorkspaceContext } from '../../../workspace-context';

export const metadata: Metadata = { title: 'Dashboard' };

export default async function DashboardViewPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const ws = await getWorkspaceContext(params);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  return <DashboardBuilder slug={ws.slug} workspaceId={ws.workspaceId} dashboardId={id} editable={false} />;
}
