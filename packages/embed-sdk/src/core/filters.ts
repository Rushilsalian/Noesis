import type { FilterValues } from './types';

function isEmpty(v: unknown): boolean {
  if (v === undefined || v === null || v === '') return true;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === 'object') {
    const r = v as { from?: unknown; to?: unknown };
    return !r.from || !r.to;
  }
  return false;
}

/**
 * Drops empty values and, when `allowed` is given, keys the dashboard does not expose (fixed filters
 * are applied by the server, so the client never sends them). Returns a fresh object.
 */
export function normalizeFilters(values: FilterValues | undefined | null, allowed?: ReadonlySet<string>): FilterValues {
  const out: FilterValues = {};
  if (!values || typeof values !== 'object') return out;
  for (const [key, value] of Object.entries(values)) {
    if (allowed && !allowed.has(key)) continue;
    if (isEmpty(value)) continue;
    out[key] = value;
  }
  return out;
}

/** Structural equality for filter values (key order is irrelevant). */
export function filtersEqual(a: FilterValues, b: FilterValues): boolean {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => k in b && JSON.stringify(a[k]) === JSON.stringify(b[k]));
}
