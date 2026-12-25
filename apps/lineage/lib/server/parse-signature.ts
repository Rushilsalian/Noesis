import { createHmac } from 'node:crypto';

/**
 * Signs a request to the Python parse function (apps/lineage/api/lineage_parse.py).
 * Send the result as `x-noesis-signature`, `ts` (unix seconds, as a string) as
 * `x-noesis-timestamp`, and `body` byte for byte as the raw request body.
 */
export function signParseRequest(secret: string, ts: string | number, body: string): string {
  return createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
}
