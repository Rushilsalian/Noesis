import { getDb, type Db } from '../db';
import { hashApiKey, isWellFormedApiKey } from './keys';

export const LAST_USED_THROTTLE_MS = 60_000;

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
 * not 401). `last_used_at` is updated at most once a minute per key; that write is best effort.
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
    try {
      await db
        .from('noesis_api_keys')
        .update({ last_used_at: now().toISOString() })
        .eq('id', data.id)
        .is('revoked_at', null);
    } catch {
      // Best effort: usage tracking must never fail a mint.
    }
  }
  return { apiKeyId: data.id, workspaceId: data.workspace_id };
}
