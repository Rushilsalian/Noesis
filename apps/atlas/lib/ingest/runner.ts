import 'server-only';
import type { MaharaCursor } from './cursor';
import { advanceCursor } from './cursor';
import {
  ingestBegin,
  ingestFinish,
  upsertProjects,
  type IngestDb,
} from './db';
import { IngestError, toIngestError, type IngestErrorCode } from './errors';
import { logIngest } from './log';
import {
  assertAccessConfirmed,
  fetchBatch as maharaFetchBatch,
  isRejected,
  normalise,
  preflight as maharaPreflight,
  toRpcRow,
  type FetchContext,
  type FetchedBatch,
} from './maharera';
import { emptyCounts, type ApprovedSource, type RunCounts, type RunStatus, type RunTrigger } from './types';

export const UPSERT_CHUNK = 500;
/** Above this share of rejected rows a run is `partial` (spec §8). */
export const REJECT_RATIO_LIMIT = 0.2;

export type BatchFetcher = (cursor: MaharaCursor, ctx: FetchContext) => Promise<FetchedBatch>;

export interface RunDeps {
  db: IngestDb;
  source: ApprovedSource;
  trigger: RunTrigger;
  startCursor: MaharaCursor;
  fetchContext: FetchContext;
  /** Injected for tests; defaults to the (disabled) MahaRERA fetchBatch. */
  fetchBatch?: BatchFetcher;
  /** Access gate run before the run is begun; defaults to `assertAccessConfirmed`. Test seam. */
  accessGate?: (source: ApprovedSource) => void;
  /** Run-start check (robots.txt etc.); defaults to the MahaRERA preflight. */
  preflight?: (ctx: FetchContext) => Promise<void>;
  /** Wall-clock budget in ms (cron: 45 s). */
  budgetMs: number;
  now?: () => number;
  /** Called after each persisted batch (backfill uses it for progress output: counts only). */
  onBatch?: (counts: Readonly<RunCounts>, cursor: MaharaCursor) => void;
}

export interface RunResult {
  runId: string;
  status: RunStatus;
  errorCode: IngestErrorCode | null;
  counts: RunCounts;
  cursor: MaharaCursor;
  durationMs: number;
}

export function decideStatus(counts: RunCounts, done: boolean): RunStatus {
  const rejectRatio = counts.rowsSeen > 0 ? counts.rowsRejected / counts.rowsSeen : 0;
  if (rejectRatio > REJECT_RATIO_LIMIT) return 'partial';
  return done ? 'ok' : 'partial';
}

/**
 * Access gate -> begin -> (fetch -> normalise -> upsert in chunks of <= 500)* -> finish.
 * The access gate runs BEFORE begin: our own refusal records no run and cannot pause the source.
 * Any IngestError after begin ends the run: blocking codes (the source said no) finish as
 * `blocked` (source paused by the DB function), others as `error`. The run is always finished
 * once begun.
 */
export async function runMaharera(deps: RunDeps): Promise<RunResult> {
  const now = deps.now ?? Date.now;
  const started = now();
  const fetchFn = deps.fetchBatch ?? maharaFetchBatch;
  (deps.accessGate ?? assertAccessConfirmed)(deps.source);
  const runId = await ingestBegin(deps.db, deps.source.slug, deps.trigger);
  logIngest({ event: 'run_begin', runId, source: deps.source.slug, trigger: deps.trigger });

  const counts = emptyCounts();
  let cursor = deps.startCursor;
  let errorCode: IngestErrorCode | null = null;
  let status: RunStatus = 'ok';
  let batches = 0;

  try {
    await (deps.preflight ?? maharaPreflight)(deps.fetchContext);
    for (;;) {
      if (now() - started > deps.budgetMs) {
        status = 'partial';
        break;
      }
      const batch = await fetchFn(cursor, deps.fetchContext);
      batches += 1;
      const valid: Record<string, unknown>[] = [];
      let maxReg: string | null = null;
      for (const raw of batch.rows) {
        counts.rowsSeen += 1;
        const n = normalise(raw);
        if (isRejected(n)) {
          counts.rowsRejected += 1;
          continue;
        }
        if (maxReg === null || n.registrationDate > maxReg) maxReg = n.registrationDate;
        valid.push(toRpcRow(n));
      }
      for (let i = 0; i < valid.length; i += UPSERT_CHUNK) {
        const out = await upsertProjects(deps.db, runId, valid.slice(i, i + UPSERT_CHUNK));
        counts.rowsInserted += out.inserted;
        counts.rowsUpdated += out.updated;
        counts.rowsUnchanged += out.unchanged;
        counts.rowsRejected += out.rejected;
        counts.rowsUnmatched += out.unmatched;
      }
      cursor = advanceCursor(
        { ...batch.nextCursor, watermark: cursor.watermark },
        {
          district: batch.nextCursor.district,
          nextPage: batch.nextCursor.page,
          maxRegistrationDate: maxReg,
          done: batch.done,
        },
      );
      deps.onBatch?.(counts, cursor);
      if (batch.done) {
        status = decideStatus(counts, true);
        break;
      }
    }
  } catch (err) {
    const e = toIngestError(err);
    errorCode = e.code;
    status = e.blocking ? 'blocked' : 'error';
  }

  const durationMs = now() - started;
  if (counts.rowsSeen > 0 && counts.rowsRejected / counts.rowsSeen > REJECT_RATIO_LIMIT) {
    logIngest({
      event: 'reject_ratio_exceeded',
      runId,
      source: deps.source.slug,
      rowsSeen: counts.rowsSeen,
      rowsRejected: counts.rowsRejected,
    });
  }
  try {
    await ingestFinish(deps.db, { runId, status, counts, cursor, errorCode });
  } catch (err) {
    // Finishing failed: surface it, the stale-run expiry in ingest_begin recovers the lock.
    logIngest({ event: 'run_finish_failed', runId, source: deps.source.slug, errorCode: toIngestError(err).code });
    throw err instanceof IngestError ? err : new IngestError('internal_error');
  }
  logIngest({
    event: 'run_finish',
    runId,
    source: deps.source.slug,
    trigger: deps.trigger,
    status,
    errorCode,
    rowsSeen: counts.rowsSeen,
    rowsInserted: counts.rowsInserted,
    rowsUpdated: counts.rowsUpdated,
    rowsUnchanged: counts.rowsUnchanged,
    rowsRejected: counts.rowsRejected,
    rowsUnmatched: counts.rowsUnmatched,
    batches,
    durationMs,
  });
  return { runId, status, errorCode, counts, cursor, durationMs };
}
