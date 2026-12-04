import { z } from 'zod';
import type { IngestDb } from './db';
import { IngestError } from './errors';

/**
 * Resumable cursor for the MahaRERA module, stored in `noesis_atlas_ingest_runs.cursor`
 * (jsonb, max 8 KB). Pagination fields are source-agnostic until the recon fixes the real
 * list shape; `since` bounds the registration date window and `watermark` is the newest
 * registration date seen so far.
 */
const IsoDay = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);

export const MaharaCursor = z.strictObject({
  v: z.literal(1),
  /** Registration-date lower bound (inclusive) this cursor was started with. */
  since: IsoDay,
  /** Opaque district being walked, so a run resumes inside the same district. */
  district: z.string().max(40).nullable(),
  /** Next page index (0-based) within `district`. */
  page: z.number().int().min(0).max(1_000_000),
  /** Newest registration date seen (null until a row is seen). */
  watermark: IsoDay.nullable(),
  done: z.boolean(),
});
export type MaharaCursor = z.infer<typeof MaharaCursor>;

export function initialCursor(since: string): MaharaCursor {
  if (!IsoDay.safeParse(since).success) throw new IngestError('bad_input');
  return { v: 1, since, district: null, page: 0, watermark: null, done: false };
}

export function parseCursor(raw: unknown): MaharaCursor {
  const r = MaharaCursor.safeParse(raw);
  if (!r.success) throw new IngestError('bad_cursor');
  return r.data;
}

/** Advance after a processed batch. Watermark only moves forward. */
export function advanceCursor(
  c: MaharaCursor,
  step: { district: string | null; nextPage: number; maxRegistrationDate: string | null; done: boolean },
): MaharaCursor {
  const wm =
    step.maxRegistrationDate !== null && (c.watermark === null || step.maxRegistrationDate > c.watermark)
      ? step.maxRegistrationDate
      : c.watermark;
  return { ...c, district: step.district, page: step.nextPage, watermark: wm, done: step.done };
}

/**
 * Choose where a run starts.
 *  - no previous cursor: start at `since` (backfill) or `fallbackSince` (cron's first run);
 *  - previous cursor unfinished and same `since` window: resume exactly there;
 *  - previous finished: incremental, from watermark minus `overlapDays` (late registrations,
 *    revised rows are re-seen but unchanged rows are no-ops by content hash).
 */
export function resumeCursor(opts: {
  previous: unknown;
  since: string;
  overlapDays?: number;
  /** Resume an unfinished cursor even if its `since` differs (cron: the window is not user-chosen). */
  resumeAnyWindow?: boolean;
}): MaharaCursor {
  if (opts.previous === null || opts.previous === undefined) return initialCursor(opts.since);
  let prev: MaharaCursor;
  try {
    prev = parseCursor(opts.previous);
  } catch {
    return initialCursor(opts.since);
  }
  if (!prev.done) return opts.resumeAnyWindow === true || prev.since === opts.since ? prev : initialCursor(opts.since);
  const base = prev.watermark ?? prev.since;
  const from = shiftDays(base, -(opts.overlapDays ?? 3));
  return initialCursor(from < opts.since ? opts.since : from);
}

export function shiftDays(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  t.setUTCDate(t.getUTCDate() + delta);
  return t.toISOString().slice(0, 10);
}

/**
 * Single entry used by cron and backfill: read the newest run of the source that stored a cursor
 * and decide where to start (see `resumeCursor`). A failed read fails the run start; it must
 * never silently fall back to a fresh window.
 */
export async function startCursorFor(
  db: IngestDb,
  sourceId: string,
  fallbackSince: string,
  opts: { resumeAnyWindow?: boolean } = {},
): Promise<MaharaCursor> {
  const { data, error } = await db
    .from('noesis_atlas_ingest_runs')
    .select('cursor')
    .eq('source_id', sourceId)
    .not('cursor', 'is', null)
    .order('started_at', { ascending: false })
    .limit(1);
  if (error) throw new IngestError('rpc_failed');
  return resumeCursor({
    previous: data?.[0]?.cursor ?? null,
    since: fallbackSince,
    ...(opts.resumeAnyWindow === true ? { resumeAnyWindow: true } : {}),
  });
}
