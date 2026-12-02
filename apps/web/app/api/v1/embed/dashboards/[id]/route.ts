import { getDb } from '../../../../../../lib/server/db';
import { authenticateEmbed, embedResponse, preflightResponse } from '../../../../../../lib/server/embed-public/common';
import { getEmbedDashboard } from '../../../../../../lib/server/embed-public/dashboard';
import { fail } from '../../../../../../lib/server/embed/result';
import { logEvent, newRequestId } from '../../../../../../lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

const ROUTE = 'GET /api/v1/embed/dashboards/:id';

export function OPTIONS(request: Request): Response {
  return preflightResponse(request);
}

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const requestId = newRequestId();
  try {
    const { id } = await ctx.params;
    const db = getDb();
    // The path id is the expected audience: a mismatch is the same uniform invalid_token.
    const outcome = await authenticateEmbed(request, db, requestId, ROUTE, id);
    if (!outcome.ok) return embedResponse(outcome.result, requestId, outcome.allowedOrigin);
    const { claims, spec, publishedVersion, origin } = outcome.auth;
    return embedResponse(await getEmbedDashboard(db, spec, publishedVersion, claims), requestId, origin);
  } catch {
    logEvent({ requestId, route: ROUTE, event: 'unhandled' });
    return embedResponse(fail('internal'), requestId, null);
  }
}
