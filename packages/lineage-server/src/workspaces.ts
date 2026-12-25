import { createServiceSupabase } from '@noesis/db/service';
import { CreateWorkspaceRequest, CreateWorkspaceResponse, Workspace } from '@noesis/shared';
import { resolveCaller } from './auth';
import { jsonError, jsonOk, logEvent, newRequestId } from './http';
import { guarded, readJson } from './route-helpers';

const ROUTE = 'POST /api/v1/workspaces';

interface WorkspaceRow {
  id: string;
  name: string;
  slug: string;
  plan: string;
  created_at: string;
}

function rowToWorkspace(row: WorkspaceRow): Workspace {
  return Workspace.parse({
    id: row.id,
    name: row.name,
    slug: row.slug,
    plan: row.plan,
    createdAt: new Date(row.created_at).toISOString(),
  });
}

/**
 * First-run workspace creation for the Lineage app (spec D9). Same `noesis_create_workspace` RPC and the same
 * replay and error mapping as the console route (`apps/web/app/api/v1/workspaces`). The new workspace has no
 * Lineage subscription, so it starts on `lineage_free`; `noesis_workspaces.plan` stays at its default.
 */
export function createWorkspaceRoute(request: Request): Promise<Response> {
  const requestId = newRequestId();
  return guarded(ROUTE, requestId, async () => {
    const caller = await resolveCaller(request, { allowCli: false, mutating: true }, requestId);
    if (caller instanceof Response) return caller;
    const userId = caller.userId;
    const parsed = await readJson(request, CreateWorkspaceRequest, requestId);
    if (!parsed.ok) return parsed.response;

    const service = createServiceSupabase();

    const replayIfOwner = async (): Promise<Response | null> => {
      const { data: existing } = await service
        .from('noesis_workspaces')
        .select('id, name, slug, plan, created_at, created_by')
        .eq('slug', parsed.data.slug)
        .maybeSingle();
      if (!existing || existing.created_by !== userId) return null;
      const { data: membership } = await service
        .from('noesis_workspace_members')
        .select('role')
        .eq('workspace_id', existing.id)
        .eq('user_id', userId)
        .eq('role', 'owner')
        .maybeSingle();
      if (!membership) return null;
      const body = CreateWorkspaceResponse.parse({
        workspace: rowToWorkspace(existing),
        role: 'owner',
        created: false,
      });
      return jsonOk(body, 200, requestId);
    };

    const { data, error } = await service.rpc('noesis_create_workspace', {
      p_name: parsed.data.name,
      p_slug: parsed.data.slug,
      p_owner: userId,
    });

    if (error) {
      logEvent({ requestId, route: ROUTE, userId, pgCode: error.code, event: 'rpc_error' });
      if (error.code === '23505') {
        return (await replayIfOwner()) ?? jsonError(409, 'slug_taken', 'That slug is already taken.', requestId);
      }
      if (error.code === 'P0001' && error.message === 'noesis_workspace_limit') {
        return (await replayIfOwner()) ?? jsonError(403, 'workspace_limit', 'Workspace limit reached.', requestId);
      }
      if (error.code === '23514') {
        return jsonError(400, 'validation_failed', 'Invalid request.', requestId);
      }
      return jsonError(500, 'internal', 'Something went wrong.', requestId);
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return jsonError(500, 'internal', 'Something went wrong.', requestId);
    const body = CreateWorkspaceResponse.parse({
      workspace: rowToWorkspace(row),
      role: 'owner',
      created: true,
    });
    return jsonOk(body, 201, requestId);
  });
}
