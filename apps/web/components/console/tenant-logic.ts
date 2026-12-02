import { TENANT_LIST_CAP, type PreviewTenant } from '@noesis/shared';

/** The tenant list endpoint returns at most this many values (see TenantPicker). */
export { TENANT_LIST_CAP };

const STORAGE_PREFIX = 'noesis:console:preview-tenant:';

export function tenantStorageKey(workspaceId: string): string {
  return `${STORAGE_PREFIX}${workspaceId}`;
}

/**
 * Parses the stored last-used tenant. Only explicit single-tenant choices are remembered: "all
 * tenants" is never restored implicitly, and malformed values are ignored.
 */
export function parseStoredTenant(raw: string | null): PreviewTenant | null {
  if (raw === null) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (v === null || typeof v !== 'object') return null;
    const { mode, value } = v as { mode?: unknown; value?: unknown };
    if (mode !== 'value') return null;
    if (typeof value === 'string' && value !== '') return { mode: 'value', value };
    if (typeof value === 'number' && Number.isFinite(value)) return { mode: 'value', value };
    return null;
  } catch {
    return null;
  }
}

/** Serialises a tenant for storage, or null when it should not be remembered. */
export function serializeTenant(t: PreviewTenant | null): string | null {
  return t !== null && t.mode === 'value' ? JSON.stringify({ mode: 'value', value: t.value }) : null;
}

const sameValue = (a: string | number, b: string | number): boolean => typeof a === typeof b && a === b;

/**
 * Decides whether the picker should replace the current tenant once the tenant list is known.
 * Returns the replacement, or undefined to keep the current one.
 *  - nothing chosen: the first tenant;
 *  - "all tenants": kept;
 *  - a remembered value that is not in a complete list: the first tenant. A list that hit the cap
 *    may simply not contain it, so the remembered value is trusted.
 */
export function reconcileTenant(
  current: PreviewTenant | null,
  options: readonly (string | number)[],
  manual: boolean,
): PreviewTenant | undefined {
  const first = options[0];
  if (manual || first === undefined) return undefined;
  if (current === null) return { mode: 'value', value: first };
  if (current.mode === 'all') return undefined;
  if (options.some((o) => sameValue(o, current.value))) return undefined;
  if (options.length >= TENANT_LIST_CAP) return undefined;
  return { mode: 'value', value: first };
}
