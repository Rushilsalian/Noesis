/**
 * Thin local interface for API key verification so this workstream does not depend on
 * `lib/server/api-keys/**` (workstream A). Signature matches the real helper:
 *   verifyApiKey(plaintext: string, deps?): Promise<{ apiKeyId; workspaceId } | null>
 *
 * Contract: resolves null for an unknown or revoked key, and THROWS (`ApiKeyLookupError` in the
 * real helper) when the lookup itself fails, which the route maps to a 500, never a 401.
 */
export type VerifyApiKey = (
  plaintext: string,
) => Promise<{ apiKeyId: string; workspaceId: string } | null>;

// TODO(merge wiring): swap this body for the real helper with a one-line change:
//   export { verifyApiKey } from '../api-keys/verify';
// Until then the adapter denies every key (fail closed).
export const verifyApiKey: VerifyApiKey = async () => null;
