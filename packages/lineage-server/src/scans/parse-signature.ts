import { createHmac } from 'node:crypto';

/**
 * HMAC-SHA256 hex of `${ts}.${body}`, sent as `x-noesis-signature` with `ts` as `x-noesis-timestamp`.
 * Same algorithm as apps/lineage/lib/server/parse-signature.ts (the Python function verifies it); a test pins
 * the two together.
 */
export function signParseRequest(secret: string, ts: string | number, body: string): string {
  return createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
}
