import { timingSafeEqual } from 'node:crypto';
import { runBillingHousekeeping } from '../../../../lib/server/billing/upi-payments';
import { jsonError, jsonOk, logEvent, newRequestId } from '../../../../lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function checkCronSecret(request: Request): boolean {
  const expected = process.env.CRON_SECRET?.trim() ?? '';
  if (!expected) return false;
  const auth = request.headers.get('authorization')?.trim() ?? '';
  const candidate = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request): Promise<Response> {
  const requestId = newRequestId();
  if (!checkCronSecret(request)) {
    return jsonError(401, 'unauthenticated', 'Unauthorized cron call.', requestId);
  }
  const summary = await runBillingHousekeeping();
  logEvent({ requestId, route: 'GET /api/cron/billing-housekeeping', event: 'ok', ...summary });
  return jsonOk(summary, 200, requestId);
}

