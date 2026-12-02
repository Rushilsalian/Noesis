import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { createServerSupabase } from '@noesis/db/server';
import type { BuilderData } from '../../../../components/console/dashboard-builder';
import { getDashboard } from '../../../../lib/server/embed/dashboards';
import { listDatasets } from '../../../../lib/server/embed/datasets';
import type { WorkspaceContext } from '../workspace-context';

const sessionUserId = cache(async (): Promise<string | null> => {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.getUser();
  return error || !data.user ? null : data.user.id;
});

/**
 * Loads the dashboard and the workspace datasets on the server, in parallel, through the same
 * service functions the API routes use (membership and role are checked inside them). This removes
 * two browser round trips (and the loading spinner) from the critical path to the first chart.
 *
 * Returns undefined on any failure other than "not found" so the client falls back to its own
 * fetch and shows the normal error state with retry.
 */
export async function loadBuilderData(ws: WorkspaceContext, dashboardId: string): Promise<BuilderData | undefined> {
  const userId = await sessionUserId();
  if (userId === null) return undefined;
  const [d, ds] = await Promise.all([getDashboard(userId, dashboardId), listDatasets(userId, ws.workspaceId)]);
  if (!d.ok) {
    if (d.status === 404) notFound();
    return undefined;
  }
  // A dashboard from another workspace must not render under this slug.
  if (d.body.workspaceId !== ws.workspaceId) notFound();
  if (!ds.ok) return undefined;
  return { dashboard: d.body, datasets: ds.body.datasets };
}
