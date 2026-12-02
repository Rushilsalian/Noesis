/**
 * The mint route's single import point for API key verification (also the test mock seam).
 * Resolves null for an unknown, revoked or out-of-scope key, and THROWS `ApiKeyLookupError`
 * when the lookup itself fails, which the route maps to a 500, never a 401.
 */
export { verifyApiKey } from '../api-keys/verify';
