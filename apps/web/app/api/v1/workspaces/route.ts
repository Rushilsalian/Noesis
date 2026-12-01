import { createServerSupabase } from '@noesis/db/server';
import { createServiceSupabase } from '@noesis/db/service';
import { CreateWorkspaceRequest, CreateWorkspaceResponse } from '@noesis/shared';
import {
  isJsonContentType,
  isSameOrigin,
  jsonError,
  jsonOk,
  logEvent,
  newRequestId,
} from '../../../../lib/server/http';
import {
  classifyPgError,
  rowToWorkspace,
  type WorkspaceRow,
} from '../../../../lib/server/workspaces';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

const ROUTE = 'POST /api/v1/workspaces';

export async function POST(request: Request): Promise<Response> {
  const requestId = newRequestId();
  const internal = () => jsonError(500, 'internal', 'Something went wrong.', requestId);

  try {
    if (!isJsonContentType(request)) {
      return jsonError(
        415,
        'unsupported_media_type',
        'Content-Type must be application/json.',
        requestId,
      );
    }
    if (!isSameOrigin(request)) {
      return jsonError(403, 'forbidden', 'Cross-origin request rejected.', requestId);
    }

    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return jsonError(400, 'validation_failed', 'Request body must be valid JSON.', requestId);
    }

    const parsed = CreateWorkspaceRequest.safeParse(raw);
    if (!parsed.success) {
      const details = parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      }));
      return jsonError(400, 'validation_failed', 'Invalid request.', requestId, details);
    }

    const session = await createServerSupabase();
    const { data: userData, error: authError } = await session.auth.getUser();
    if (authError || !userData.user) {
      return jsonError(401, 'unauthenticated', 'Sign in required.', requestId);
    }
    const userId = userData.user.id;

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
        workspace: rowToWorkspace(existing as WorkspaceRow),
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
      const action = classifyPgError(error);
      logEvent({ requestId, route: ROUTE, userId, pgCode: error.code, event: 'rpc_error' });
      switch (action.kind) {
        case 'conflict_check': {
          const replay = await replayIfOwner();
          return replay ?? jsonError(409, 'slug_taken', 'That slug is already taken.', requestId);
        }
        case 'limit_check': {
          const replay = await replayIfOwner();
          return replay ?? jsonError(403, 'workspace_limit', 'Workspace limit reached.', requestId);
        }
        case 'validation':
          return jsonError(400, 'validation_failed', 'Invalid request.', requestId);
        default:
          return internal();
      }
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return internal();
    const body = CreateWorkspaceResponse.parse({
      workspace: rowToWorkspace(row as WorkspaceRow),
      role: 'owner',
      created: true,
    });
    return jsonOk(body, 201, requestId);
  } catch {
    logEvent({ requestId, route: ROUTE, event: 'unhandled' });
    return internal();
  }
}
