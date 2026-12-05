import { AtlasWatchesResponse, CreateAtlasWatchRequest, Uuid, type AtlasWatch } from '@noesis/shared';
import { z } from 'zod';
import { jsonError, jsonOk, newRequestId } from '../../../../../lib/server/http';
import { authorizeAtlasCaller } from '../../../../../lib/server/pipeline';
import { parseWorkspaceQuery } from '../../../../../lib/server/query';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

const DeleteWatchQuery = z.strictObject({ workspaceId: Uuid, id: Uuid });

function mapWatch(r: {
  id: string;
  workspace_id: string;
  micromarket_id: string;
  city: string;
  metric: string;
  min_delta: number;
  email_enabled: boolean;
  last_value: number | null;
  last_evaluated_at: string | null;
  created_at: string;
}): AtlasWatch {
  return {
    id: r.id,
    workspaceId: r.workspace_id,
    micromarketId: r.micromarket_id,
    city: r.city as AtlasWatch['city'],
    metric: r.metric as AtlasWatch['metric'],
    minDelta: r.min_delta,
    emailEnabled: r.email_enabled,
    lastValue: r.last_value,
    lastEvaluatedAt: r.last_evaluated_at,
    createdAt: r.created_at,
  };
}

export async function GET(request: Request): Promise<Response> {
  const requestId = newRequestId();
  const parsed = parseWorkspaceQuery(request.url);
  if (!parsed.ok) return jsonError(400, 'validation_failed', 'The request is not valid.', requestId, { details: parsed.details });

  const auth = await authorizeAtlasCaller(parsed.value.workspaceId, 'atlas.watches.list', requestId);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.db
    .from('noesis_atlas_watches')
    .select('id,workspace_id,micromarket_id,city,metric,min_delta,email_enabled,last_value,last_evaluated_at,created_at')
    .eq('workspace_id', parsed.value.workspaceId)
    .eq('user_id', auth.userId)
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) return jsonError(500, 'internal', 'Something went wrong.', requestId);
  const body = AtlasWatchesResponse.parse({ watches: (data ?? []).map(mapWatch) });
  return jsonOk(body, requestId, 'private, no-store');
}

export async function POST(request: Request): Promise<Response> {
  const requestId = newRequestId();
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError(400, 'validation_failed', 'Invalid JSON body.', requestId);
  }
  const parsed = CreateAtlasWatchRequest.safeParse(raw);
  if (!parsed.success) {
    return jsonError(400, 'validation_failed', 'The request is not valid.', requestId, {
      details: parsed.error.issues.slice(0, 5).map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }

  const auth = await authorizeAtlasCaller(parsed.data.workspaceId, 'atlas.watches.create', requestId);
  if (!auth.ok) return auth.response;

  const { data: mm, error: mmErr } = await auth.db
    .from('noesis_atlas_micromarkets')
    .select('id,city')
    .eq('id', parsed.data.micromarketId)
    .maybeSingle();
  if (mmErr) return jsonError(500, 'internal', 'Something went wrong.', requestId);
  if (!mm) return jsonError(404, 'not_found', 'Micro-market not found.', requestId);

  const city = parsed.data.city ?? (mm.city as AtlasWatch['city']);
  const { data, error } = await auth.db
    .from('noesis_atlas_watches')
    .upsert(
      {
        workspace_id: parsed.data.workspaceId,
        user_id: auth.userId,
        micromarket_id: parsed.data.micromarketId,
        city,
        metric: parsed.data.metric,
        min_delta: parsed.data.minDelta,
        email_enabled: parsed.data.emailEnabled,
      },
      { onConflict: 'workspace_id,user_id,micromarket_id,metric' },
    )
    .select('id,workspace_id,micromarket_id,city,metric,min_delta,email_enabled,last_value,last_evaluated_at,created_at')
    .single();

  if (error || !data) return jsonError(500, 'internal', 'Something went wrong.', requestId);
  return jsonOk({ watch: mapWatch(data) }, requestId, 'private, no-store');
}

export async function DELETE(request: Request): Promise<Response> {
  const requestId = newRequestId();
  const u = new URL(request.url);
  const parsed = DeleteWatchQuery.safeParse({
    workspaceId: u.searchParams.get('workspaceId'),
    id: u.searchParams.get('id'),
  });
  if (!parsed.success) return jsonError(400, 'validation_failed', 'The request is not valid.', requestId);

  const auth = await authorizeAtlasCaller(parsed.data.workspaceId, 'atlas.watches.delete', requestId);
  if (!auth.ok) return auth.response;

  const { error } = await auth.db
    .from('noesis_atlas_watches')
    .delete()
    .eq('id', parsed.data.id)
    .eq('workspace_id', parsed.data.workspaceId)
    .eq('user_id', auth.userId);

  if (error) return jsonError(500, 'internal', 'Something went wrong.', requestId);
  return jsonOk({ deleted: true }, requestId, 'private, no-store');
}

