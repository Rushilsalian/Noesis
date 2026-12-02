import { jsonError, jsonOk, logEvent, newRequestId } from '../../../../lib/server/http';
import { isCronAuthorized } from '../../../../lib/server/lineage/cleanup';
import { runHousekeeping } from './housekeeping';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const ROUTE = 'GET /api/cron/embed-housekeeping';

export async function GET(request: Request): Promise<Response> {
  const requestId = newRequestId();
  if (!isCronAuthorized(request)) {
    return jsonError(401, 'unauthenticated', 'Unauthorized.', requestId);
  }
  try {
    const result = await runHousekeeping();
    console.error(JSON.stringify({ requestId, route: ROUTE, event: 'housekeeping', ...result }));
    // Non-2xx on partial failure so Vercel flags the cron run; counts are still returned.
    return jsonOk(result, result.failed.length > 0 ? 500 : 200, requestId);
  } catch {
    logEvent({ requestId, route: ROUTE, event: 'unhandled' });
    return jsonError(500, 'internal', 'Something went wrong.', requestId);
  }
}
