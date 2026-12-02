import { EmbedQueryRequest } from '@noesis/shared';
import { getDb } from '../../../../../lib/server/db';
import { authenticateEmbed, embedResponse, preflightResponse } from '../../../../../lib/server/embed-public/common';
import { embedQuery } from '../../../../../lib/server/embed-public/query';
import { fail } from '../../../../../lib/server/embed/result';
import { isJsonContentType, logEvent, newRequestId } from '../../../../../lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const ROUTE = 'POST /api/v1/embed/query';
const MAX_BODY_BYTES = 16 * 1024;

export function OPTIONS(request: Request): Response {
  return preflightResponse(request);
}

export async function POST(request: Request): Promise<Response> {
  const requestId = newRequestId();
  try {
    const db = getDb();
    // The dashboard is the token audience; the client cannot name another one.
    const outcome = await authenticateEmbed(request, db, requestId, ROUTE);
    if (!outcome.ok) return embedResponse(outcome.result, requestId, outcome.allowedOrigin);
    const { claims, spec, origin } = outcome.auth;

    if (!isJsonContentType(request)) {
      return embedResponse(fail('unsupported_media_type'), requestId, origin);
    }
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return embedResponse(fail('payload_too_large'), requestId, origin);
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return embedResponse(fail('validation_failed'), requestId, origin);
    }
    // Strict schema: `query`, `tenant`, `datasetId` and any other key are rejected.
    const parsed = EmbedQueryRequest.safeParse(raw);
    if (!parsed.success) {
      return embedResponse(
        fail('validation_failed', parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))),
        requestId,
        origin,
      );
    }
    return embedResponse(await embedQuery(db, spec, claims, parsed.data, requestId), requestId, origin);
  } catch {
    logEvent({ requestId, route: ROUTE, event: 'unhandled' });
    return embedResponse(fail('internal'), requestId, null);
  }
}
