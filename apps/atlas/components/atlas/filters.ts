import { ATLAS_MAX_RANGE_MONTHS, IsoMonth, monthSpan, type AtlasFilters } from '@noesis/shared';

export interface RawFilters {
  from: string;
  to: string;
  statuses: string[];
}

/** Returns a user-facing message when the range is unusable, otherwise null. */
export function rangeError(f: Pick<RawFilters, 'from' | 'to'>): string | null {
  if (!IsoMonth.safeParse(f.from).success || !IsoMonth.safeParse(f.to).success) return 'Choose a start and an end month.';
  const span = monthSpan(f.from, f.to);
  if (span < 1) return 'The end month must not be before the start month.';
  if (span > ATLAS_MAX_RANGE_MONTHS) return `Choose a range of at most ${ATLAS_MAX_RANGE_MONTHS} months.`;
  return null;
}

export function toAtlasFilters(f: RawFilters): AtlasFilters {
  return { from: f.from, to: f.to, ...(f.statuses.length > 0 ? { statuses: [...f.statuses].sort() } : {}) };
}

export function filterKey(f: AtlasFilters): string {
  return `${f.from}|${f.to}|${(f.statuses ?? []).join(',')}`;
}
