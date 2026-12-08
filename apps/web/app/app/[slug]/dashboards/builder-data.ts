import 'server-only';
import { notFound } from 'next/navigation';
import { getCurrentUser } from '@noesis/auth';
import type { BuilderData } from '../../../../components/console/dashboard-builder';
import { getDashboard } from '../../../../lib/server/embed/dashboards';
import { listDatasets } from '../../../../lib/server/embed/datasets';
import type { WorkspaceContext } from '../workspace-context';

export async function loadBuilderData(ws: WorkspaceContext, dashboardId: string): Promise<BuilderData | undefined> {
  const user = await getCurrentUser();
  if (!user) return undefined;
  const [d, ds] = await Promise.all([getDashboard(user.id, dashboardId), listDatasets(user.id, ws.workspaceId)]);
  if (!d.ok) {
    if (d.status === 404) notFound();
    return undefined;
  }
  if (d.body.workspaceId !== ws.workspaceId) notFound();
  if (!ds.ok) return undefined;
  return { dashboard: d.body, datasets: ds.body.datasets };
}
