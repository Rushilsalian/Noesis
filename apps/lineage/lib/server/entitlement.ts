import { withUserRls } from '@noesis/db/rls';
import { getLineageEntitlement, type LineageEntitlement } from '@noesis/lineage-server';

/** Plan, limits and usage for one workspace, read as `noesis_app` under RLS (members only). */
export function loadEntitlement(userId: string, workspaceId: string): Promise<LineageEntitlement> {
  return withUserRls(userId, (client) => getLineageEntitlement(client, workspaceId));
}
