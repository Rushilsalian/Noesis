/**
 * API key verification for the mint route, re-exported from workstream A's helper.
 *   verifyApiKey(plaintext: string, deps?): Promise<{ apiKeyId; workspaceId } | null>
 *
 * Contract: resolves null for an unknown, revoked or out-of-scope key, and THROWS
 * `ApiKeyLookupError` when the lookup itself fails, which the route maps to a 500, never a 401.
 */
export type VerifyApiKey = (
  plaintext: string,
) => Promise<{ apiKeyId: string; workspaceId: string } | null>;

export { verifyApiKey } from '../api-keys/verify';
