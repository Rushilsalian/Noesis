import { randomBytes } from 'node:crypto';
import { API_KEY_REGEX, ApiKeyScope, ApiKeySummary } from '@noesis/shared';
import { randomBase62, sha256Hex, type RandomSource } from '../lineage/generators';

export const API_KEY_BODY_LENGTH = 43;
export const API_KEY_PREFIX_LENGTH = 11;

/** `nk_` + 43 base62 chars from a CSPRNG (rejection sampling, no modulo bias). */
export function generateApiKey(source: RandomSource = randomBytes): string {
  return `nk_${randomBase62(API_KEY_BODY_LENGTH, source)}`;
}

export function apiKeyPrefix(plaintext: string): string {
  return plaintext.slice(0, API_KEY_PREFIX_LENGTH);
}

/** SHA-256 hex. A fast hash is enough: the key carries about 256 bits of entropy. */
export function hashApiKey(plaintext: string): string {
  return sha256Hex(plaintext);
}

export function isWellFormedApiKey(plaintext: string): boolean {
  return API_KEY_REGEX.test(plaintext);
}

/** Never includes key_hash. */
export const API_KEY_COLUMNS =
  'id, workspace_id, name, key_prefix, scopes, created_at, created_by, last_used_at, revoked_at';

export interface ApiKeyRow {
  id: string;
  workspace_id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  created_at: string;
  created_by: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
}

const iso = (v: string | null): string | null => (v === null ? null : new Date(v).toISOString());

/** Maps a row to the public summary. The hash is never selected, so it cannot leak. */
export function rowToApiKeySummary(row: ApiKeyRow): ApiKeySummary {
  return ApiKeySummary.parse({
    id: row.id,
    name: row.name,
    prefix: row.key_prefix,
    scopes: row.scopes.filter((s) => ApiKeyScope.safeParse(s).success),
    createdAt: new Date(row.created_at).toISOString(),
    createdBy: row.created_by,
    lastUsedAt: iso(row.last_used_at),
    revokedAt: iso(row.revoked_at),
  });
}
