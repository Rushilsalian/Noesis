import { AtlasAlertsResponse, MarkAtlasAlertReadRequest, type AtlasAlert } from '@noesis/shared';
import { jsonError, jsonOk, newRequestId } from '../../../../../lib/server/http';
import { authorizeAtlasCaller } from '../../../../../lib/server/pipeline';
import { parseWorkspaceQuery } from '../../../../../lib/server/query';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

function mapAlert(r: {
  id: string;
  watch_id: string;
  workspace_id: string;
  micromarket_id: string;
  city: string;
  metric: string;
  previous_value: number;
  current_value: number;
  delta: number;
  summary: string;
  email_status: string;
  read_at: string | null;
  created_at: string;
}): AtlasAlert {
  return {
    id: r.id,
    watchId: r.watch_id,
    workspaceId: r.workspace_id,
    micromarketId: r.micromarket_id,
    city: r.city as AtlasAlert['city'],
    metric: r.metric as AtlasAlert['metric'],
    previousValue: r.previous_value,
    currentValue: r.current_value,
    delta: r.delta,
    summary: r.summary,
    emailStatus: r.email_status as AtlasAlert['emailStatus'],
    readAt: r.read_at,
    createdAt: r.created_at,
  };
}

export async function GET(request: Request): Promise<Response> {
  const requestId = newRequestId();
  const parsed = parseWorkspaceQuery(request.url);
  if (!parsed.ok) return jsonError(400, 'validation_failed', 'The request is not valid.', requestId, { details: parsed.details });

  const auth = await authorizeAtlasCaller(parsed.value.workspaceId, 'atlas.alerts.list', requestId);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.db
    .from('noesis_atlas_alerts')
    .select('id,watch_id,workspace_id,micromarket_id,city,metric,previous_value,current_value,delta,summary,email_status,read_at,created_at')
    .eq('workspace_id', parsed.value.workspaceId)
    .eq('user_id', auth.userId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) return jsonError(500, 'internal', 'Something went wrong.', requestId);
  const alerts = (data ?? []).map(mapAlert);
  const unreadCount = alerts.filter((a) => a.readAt === null).length;
  const body = AtlasAlertsResponse.parse({ alerts, unreadCount });
  return jsonOk(body, requestId, 'private, no-store');
}

export async function PATCH(request: Request): Promise<Response> {
  const requestId = newRequestId();
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError(400, 'validation_failed', 'Invalid JSON body.', requestId);
  }
  const parsed = MarkAtlasAlertReadRequest.safeParse(raw);
  if (!parsed.success) return jsonError(400, 'validation_failed', 'The request is not valid.', requestId);

  const auth = await authorizeAtlasCaller(parsed.data.workspaceId, 'atlas.alerts.read', requestId);
  if (!auth.ok) return auth.response;

  let q = auth.db
    .from('noesis_atlas_alerts')
    .update({ read_at: new Date().toISOString() })
    .eq('workspace_id', parsed.data.workspaceId)
    .eq('user_id', auth.userId)
    .is('read_at', null);

  if (parsed.data.alertId) {
    q = q.eq('id', parsed.data.alertId);
  }
  const { error } = await q;
  if (error) return jsonError(500, 'internal', 'Something went wrong.', requestId);
  return jsonOk({ ok: true }, requestId, 'private, no-store');
}

