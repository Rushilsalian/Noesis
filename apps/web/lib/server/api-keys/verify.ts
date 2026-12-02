import { getDb, type Db } from '../db';
import { scheduleAfter } from '../embed/engine';
import { logEvent } from '../http';
import { hashApiKey, isWellFormedApiKey } from './keys';

/** `last_used_at` is written at most once per 5 minutes per key (spec section 5). */
export const LAST_USED_THROTTLE_MS = 5 * 60_000;

export interface VerifiedApiKey {
  apiKeyId: string;
  workspaceId: string;
}

export class ApiKeyLookupError extends Error {
  constructor() {
    super('api_key_lookup_failed');
    this.name = 'ApiKeyLookupError';
  }
}

/**
 * Verifies an `nk_` key for minting: SHA-256 lookup on `key_hash` (unique index, so equality is
 * done by the database), not revoked, scope `embed:mint`. Returns null for any invalid key.
 * Malformed input still does a hash and a lookup (of a fixed dummy hash), so timing does not
 * reveal why a key was rejected. Throws ApiKeyLookupError on a database failure (caller: 500,
 * not 401). `last_used_at` is updated at most once every 5 minutes per key, after the response.
 */
export async function verifyApiKey(
  plaintext: string,
  deps: { db?: Db; now?: () => Date } = {},
): Promise<VerifiedApiKey | null> {
  const db = deps.db ?? getDb();
  const now = deps.now ?? ((): Date => new Date());
  const wellFormed = isWellFormedApiKey(plaintext);
  const keyHash = wellFormed ? hashApiKey(plaintext) : hashApiKey('invalid');

  const { data, error } = await db
    .from('noesis_api_keys')
    .select('id, workspace_id, last_used_at')
    .eq('key_hash', keyHash)
    .is('revoked_at', null)
    .contains('scopes', ['embed:mint'])
    .maybeSingle();
  if (error) throw new ApiKeyLookupError();
  if (!wellFormed || !data) return null;

  const last = data.last_used_at === null ? null : new Date(data.last_used_at).getTime();
  if (last === null || now().getTime() - last >= LAST_USED_THROTTLE_MS) {
    // Off the response path and best effort: usage tracking never fails or delays a mint.
    const id = data.id;
    scheduleAfter(async () => {
      const { error: updateError } = await db
        .from('noesis_api_keys')
        .update({ last_used_at: now().toISOString() })
        .eq('id', id)
        .is('revoked_at', null);
      if (updateError) {
        logEvent({ requestId: 'api-key-usage', route: 'verifyApiKey', event: 'last_used_update_failed', ...(updateError.code ? { pgCode: updateError.code } : {}) });
      }
    });
  }
  return { apiKeyId: data.id, workspaceId: data.workspace_id };
}
