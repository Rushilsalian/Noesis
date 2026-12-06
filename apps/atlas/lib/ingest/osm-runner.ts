import 'server-only';
import type { AtlasCity } from '@noesis/shared';
import { ingestBegin, ingestFinish, upsertProjects, type IngestDb } from './db';
import { IngestError, toIngestError, type IngestErrorCode } from './errors';
import { logIngest } from './log';
import { isOsmRejected, normaliseOsmElement, toOsmRpcRow } from './osm-features';
import { emptyCounts, type ApprovedSource, type RunCounts, type RunStatus, type RunTrigger } from './types';

export const UPSERT_CHUNK = 500;

export interface OsmRunResult {
  runId: string;
  status: RunStatus;
  errorCode: IngestErrorCode | null;
  counts: RunCounts;
  durationMs: number;
}

/**
 * Ingests batches of raw OSM elements under an `osm` run (`backfill` or `cron`).
 * Errors finish the run as `error` (never `blocked`, so transient Overpass 502/504/429 responses
 * do not pause `osm`).
 */
export async function runOsmFeatureBatches(opts: {
  db: IngestDb;
  source: ApprovedSource;
  trigger: RunTrigger;
  city?: AtlasCity;
  batches: AsyncIterable<readonly unknown[]>;
  onBatch?: (counts: Readonly<RunCounts>) => void;
  now?: () => number;
}): Promise<OsmRunResult> {
  const city: AtlasCity = opts.city ?? 'MMR';
  const now = opts.now ?? Date.now;
  const started = now();
  const runId = await ingestBegin(opts.db, opts.source.slug, opts.trigger);
  logIngest({ event: 'run_begin', runId, source: opts.source.slug, trigger: opts.trigger });

  const counts = emptyCounts();
  let errorCode: IngestErrorCode | null = null;
  let status: RunStatus = 'ok';

  try {
    let buffer: Record<string, unknown>[] = [];
    const flush = async (): Promise<void> => {
      if (buffer.length === 0) return;
      for (let i = 0; i < buffer.length; i += UPSERT_CHUNK) {
        const out = await upsertProjects(opts.db, runId, buffer.slice(i, i + UPSERT_CHUNK), city);
        counts.rowsInserted += out.inserted;
        counts.rowsUpdated += out.updated;
        counts.rowsUnchanged += out.unchanged;
        counts.rowsRejected += out.rejected;
        counts.rowsUnmatched += out.unmatched;
      }
      buffer = [];
      opts.onBatch?.(counts);
    };

    for await (const batch of opts.batches) {
      for (const raw of batch) {
        counts.rowsSeen += 1;
        const n = normaliseOsmElement(raw, city);
        if (isOsmRejected(n)) {
          counts.rowsRejected += 1;
          continue;
        }
        buffer.push(toOsmRpcRow(n));
        if (buffer.length >= UPSERT_CHUNK) await flush();
      }
    }
    await flush();
  } catch (err) {
    const e = toIngestError(err);
    errorCode = e.code;
    status = 'error';
  }

  const durationMs = now() - started;
  try {
    await ingestFinish(opts.db, {
      runId,
      status,
      counts,
      cursor: { updatedAt: new Date(now()).toISOString() },
      errorCode,
    });
  } catch (err) {
    logIngest({ event: 'run_finish_failed', runId, source: opts.source.slug, errorCode: toIngestError(err).code });
    throw err instanceof IngestError ? err : new IngestError('internal_error');
  }

  logIngest({
    event: 'run_finish',
    runId,
    source: opts.source.slug,
    trigger: opts.trigger,
    status,
    errorCode,
    rowsSeen: counts.rowsSeen,
    rowsInserted: counts.rowsInserted,
    rowsUpdated: counts.rowsUpdated,
    rowsUnchanged: counts.rowsUnchanged,
    rowsRejected: counts.rowsRejected,
    rowsUnmatched: counts.rowsUnmatched,
    durationMs,
  });
  return { runId, status, errorCode, counts, durationMs };
}

