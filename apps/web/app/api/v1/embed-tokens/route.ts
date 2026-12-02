import { MintTokenRequest } from '@noesis/shared';
import { getDb } from '../../../../lib/server/db';
import { fail, rateLimited, respond } from '../../../../lib/server/embed/result';
import { verifyApiKey } from '../../../../lib/server/embed-public/api-key-adapter';
import { loadSigningKeys } from '../../../../lib/server/embed-public/jwt';
import { readCappedJson } from '../../../../lib/server/embed-public/body';
import { apiKeyFromHeader, mintToken } from '../../../../lib/server/embed-public/mint';
import { jsonError, logEvent, newRequestId } from '../../../../lib/server/http';
import { guarded } from '../../../../lib/server/lineage/route-helpers';
import { allowUnauthenticatedFailure } from '../../../../lib/server/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

const MAX_BODY_BYTES = 8 * 1024;
const ROUTE = 'POST /api/v1/embed-tokens';

/**
 * Server-to-server only: a browser request (it carries Origin or Sec-Fetch-Site) is
 * rejected, and no CORS headers are ever sent, so a browser can neither call nor read this route.
 */
export async function POST(request: Request): Promise<Response> {
  const requestId = newRequestId();
  return guarded(ROUTE, requestId, async () => {
    // `sec-fetch-mode` is NOT checked: Node's fetch (undici) sends `sec-fetch-mode: cors` on every
    // request, so it cannot tell a server from a browser. `Origin` and `Sec-Fetch-Site` are only
    // ever sent by browsers.
    if (request.headers.has('origin') || request.headers.has('sec-fetch-site')) {
      return jsonError(403, 'forbidden', 'Mint tokens from your server, not from a browser.', requestId);
    }
    const apiKey = apiKeyFromHeader(request);
    if (!apiKey) {
      return respond(allowUnauthenticatedFailure(request) ? fail('invalid_api_key') : rateLimited(30), requestId);
    }
    // Authenticate BEFORE reading the body: an unauthenticated caller costs one key lookup.
    // verifyApiKey throws when the lookup itself fails: that is a 500, not a 401 (guarded()).
    const key = await verifyApiKey(apiKey);
    if (!key) {
      return respond(allowUnauthenticatedFailure(request) ? fail('invalid_api_key') : rateLimited(30), requestId);
    }
    const parsed = await readCappedJson(request, MintTokenRequest, MAX_BODY_BYTES);
    if (!parsed.ok) return respond(parsed.result, requestId);

    let keys;
    try {
      keys = loadSigningKeys();
    } catch {
      logEvent({ requestId, route: ROUTE, event: 'signing_key_config_error' });
      return respond(fail('internal'), requestId);
    }
    const result = await mintToken(key, parsed.data, { db: getDb(), keys, requestId });
    return respond(result, requestId);
  });
}
