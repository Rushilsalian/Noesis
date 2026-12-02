import { MintTokenRequest } from '@noesis/shared';
import { getDb } from '../../../../lib/server/db';
import { fail, rateLimited, respond } from '../../../../lib/server/embed/result';
import { verifyApiKey } from '../../../../lib/server/embed-public/api-key-adapter';
import { loadSigningKeys } from '../../../../lib/server/embed-public/jwt';
import { apiKeyFromHeader, mintToken } from '../../../../lib/server/embed-public/mint';
import { jsonError, logEvent, newRequestId } from '../../../../lib/server/http';
import { guarded, readJson } from '../../../../lib/server/lineage/route-helpers';
import { allowUnauthenticatedFailure } from '../../../../lib/server/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

const ROUTE = 'POST /api/v1/embed-tokens';

/**
 * Server-to-server only: a browser request (it carries Origin, or Fetch Metadata headers) is
 * rejected, and no CORS headers are ever sent, so a browser can neither call nor read this route.
 */
export async function POST(request: Request): Promise<Response> {
  const requestId = newRequestId();
  return guarded(ROUTE, requestId, async () => {
    if (request.headers.has('origin') || request.headers.has('sec-fetch-site') || request.headers.has('sec-fetch-mode')) {
      return jsonError(403, 'forbidden', 'Mint tokens from your server, not from a browser.', requestId);
    }
    const apiKey = apiKeyFromHeader(request);
    if (!apiKey) {
      return respond(allowUnauthenticatedFailure(request) ? fail('invalid_api_key') : rateLimited(30), requestId);
    }
    const parsed = await readJson(request, MintTokenRequest, requestId);
    if (!parsed.ok) return parsed.response;

    let keys;
    try {
      keys = loadSigningKeys();
    } catch {
      logEvent({ requestId, route: ROUTE, event: 'signing_key_config_error' });
      return respond(fail('internal'), requestId);
    }
    // verifyApiKey throws when the lookup itself fails: that is a 500, not a 401 (guarded()).
    const result = await mintToken(apiKey, parsed.data, { db: getDb(), verifyApiKey, keys, requestId });
    if (!result.ok && result.code === 'invalid_api_key' && !allowUnauthenticatedFailure(request)) {
      return respond(rateLimited(30), requestId);
    }
    return respond(result, requestId);
  });
}
