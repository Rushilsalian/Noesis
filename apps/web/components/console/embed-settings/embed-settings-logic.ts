import type { ApiKeySummary } from '@noesis/shared';
import type { ClientError } from '../api';

/** Embed settings are for owners and admins only (the server enforces this on every route). */
export function canManageEmbed(role: string): boolean {
  return role === 'owner' || role === 'admin';
}

export function isKeyActive(k: Pick<ApiKeySummary, 'revokedAt'>): boolean {
  return k.revokedAt === null;
}

/** Active keys first, then revoked; newest first within each group. */
export function sortKeys(keys: readonly ApiKeySummary[]): ApiKeySummary[] {
  return [...keys].sort((a, b) => {
    const rank = Number(!isKeyActive(a)) - Number(!isKeyActive(b));
    return rank !== 0 ? rank : b.createdAt.localeCompare(a.createdAt);
  });
}

/** Returns an error message, or null when the name is acceptable (mirrors `ApiKeyName`: 1-80 after trim). */
export function validateKeyName(raw: string): string | null {
  const name = raw.trim();
  if (name.length === 0) return 'Give the key a name, for example "Production backend".';
  if (name.length > 80) return 'Use 80 characters or fewer.';
  return null;
}

export function formatWhen(iso: string | null, empty: string, timeZone?: string): string {
  if (iso === null) return empty;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return empty;
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    ...(timeZone ? { timeZone } : {}),
  }).format(d);
}

/** `createdBy` is a user id only; show a short form (the full id is in the title attribute). */
export function shortId(id: string | null): string {
  return id === null ? 'Unknown' : id.slice(0, 8);
}

export function describeKeyError(e: ClientError): string {
  if (e.code === 'workspace_limit') return e.message || 'This workspace has reached its limit of active API keys. Revoke one first.';
  if (e.code === 'forbidden') return 'Only workspace owners and admins can manage API keys.';
  if (e.code === 'validation_failed') return e.details?.[0]?.message ?? e.message ?? 'The key name is not valid.';
  return e.message || 'Something went wrong. Try again.';
}

export function describeOriginError(e: ClientError): string {
  if (e.code === 'validation_failed') {
    return e.details?.[0]?.message ?? e.message ?? 'That origin is not valid.';
  }
  if (e.code === 'workspace_limit') return e.message || 'This workspace has reached its limit of allowed origins.';
  if (e.code === 'forbidden') return 'Only workspace owners and admins can manage allowed origins.';
  return e.message || 'Something went wrong. Try again.';
}

/** One-time secret shown after creating a key. It lives only while the dialog is open. */
export interface Reveal {
  name: string;
  prefix: string;
  plaintext: string;
}
export type RevealState = Reveal | null;
export type RevealAction = { type: 'show'; reveal: Reveal } | { type: 'close' };

export function revealReducer(_state: RevealState, action: RevealAction): RevealState {
  return action.type === 'show' ? action.reveal : null;
}
