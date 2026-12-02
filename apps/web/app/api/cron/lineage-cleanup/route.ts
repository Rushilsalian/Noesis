import { jsonError, jsonOk, logEvent, newRequestId } from '../../../../lib/server/http';
import { isCronAuthorized, runCleanup } from '../../../../lib/server/lineage/cleanup';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const ROUTE = 'GET /api/cron/lineage-cleanup';

export async function GET(request: Request): Promise<Response> {
  const requestId = newRequestId();
  if (!isCronAuthorized(request)) {
    return jsonError(401, 'unauthenticated', 'Unauthorized.', requestId);
  }
  try {
    const counts = await runCleanup();
    console.error(JSON.stringify({ requestId, route: ROUTE, event: 'cleanup', ...counts }));
    return jsonOk(counts, 200, requestId);
  } catch {
    logEvent({ requestId, route: ROUTE, event: 'unhandled' });
    return jsonError(500, 'internal', 'Something went wrong.', requestId);
  }
}
