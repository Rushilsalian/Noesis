import { jsonError, jsonOk, logEvent, newRequestId } from '../../../../lib/server/http';
import { isCronAuthorized } from '../../../../lib/server/lineage/cleanup';
import { runDueReportSchedules } from '../../../../lib/server/reports/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const ROUTE = 'GET /api/cron/reports';

export async function GET(request: Request): Promise<Response> {
  const requestId = newRequestId();
  // Triggered hourly by Supabase pg_cron with the dedicated REPORTS_CRON_SECRET; CRON_SECRET still works for manual runs.
  if (!isCronAuthorized(request) && !isCronAuthorized(request, process.env.REPORTS_CRON_SECRET)) {
    return jsonError(401, 'unauthenticated', 'Unauthorized.', requestId);
  }
  try {
    const result = await runDueReportSchedules();
    logEvent({
      requestId,
      route: ROUTE,
      event: result.unconfigured ? 'email_unconfigured' : 'reports_cron_completed',
    });
    return jsonOk(result, 200, requestId);
  } catch {
    logEvent({ requestId, route: ROUTE, event: 'unhandled' });
    return jsonError(500, 'internal', 'Something went wrong.', requestId);
  }
}

