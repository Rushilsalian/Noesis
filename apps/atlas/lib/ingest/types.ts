/** Source slugs as stored in `noesis_atlas_sources.slug`. Retired/rejected sources are absent. */
export type SourceSlug = 'osm' | 'data_gov_in' | 'rbi_hpi';

export type RunTrigger = 'cron' | 'backfill' | 'manual';
export type RunStatus = 'ok' | 'partial' | 'blocked' | 'error';

export interface RunCounts {
  rowsSeen: number;
  rowsInserted: number;
  rowsUpdated: number;
  rowsUnchanged: number;
  rowsRejected: number;
  rowsUnmatched: number;
}

export function emptyCounts(): RunCounts {
  return { rowsSeen: 0, rowsInserted: 0, rowsUpdated: 0, rowsUnchanged: 0, rowsRejected: 0, rowsUnmatched: 0 };
}

/** A source row as read by the guard (columns added by migration 20261203000100). */
export interface ApprovedSource {
  id: string;
  slug: string;
  name: string;
  licence: string;
  attribution: string;
  approvalNote: string | null;
  approvedOn: string;
  lastIngestedAt: string | null;
}
