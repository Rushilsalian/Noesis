import 'server-only';
import { createServiceSupabase } from '@noesis/db/service';
import type { Json } from '@noesis/db/types';
import { z } from 'zod';
import { IngestError } from './errors';
import { emptyCounts, type RunCounts, type RunStatus, type RunTrigger } from './types';

/**
 * Typed access to the Atlas RPCs (migrations 20261203000300 and later) and the few tables the
 * loaders touch. The client is the generated `Database`-typed service client; every RPC result
 * is still validated with Zod because the generated return types are not a runtime guarantee.
 * Service role: callers (cron route, scripts) must have passed their own checks first.
 */

/** The Database-typed service client (`@noesis/db`), the only client ingestion uses. */
export type IngestDb = ReturnType<typeof createServiceSupabase>;

export function createIngestDb(): IngestDb {
  return createServiceSupabase();
}

interface RpcOutcome {
  data: unknown;
  error: { message: string; code?: string } | null;
}

function unwrap(res: RpcOutcome): unknown {
  // Message may carry server text; it is dropped, only a fixed code is raised.
  if (res.error) throw new IngestError('rpc_failed');
  return res.data;
}

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) throw new IngestError('rpc_bad_response');
  return r.data;
}

const Uuid = z.uuid();
const Count = z.number().int().nonnegative();

export async function ingestBegin(db: IngestDb, slug: string, trigger: RunTrigger): Promise<string> {
  return parse(Uuid, unwrap(await db.rpc('noesis_atlas_ingest_begin', { p_slug: slug, p_trigger: trigger })));
}

export interface FinishArgs {
  runId: string;
  status: RunStatus;
  counts: RunCounts;
  cursor: Json | null;
  errorCode: string | null;
}

export async function ingestFinish(db: IngestDb, a: FinishArgs): Promise<void> {
  unwrap(await db.rpc('noesis_atlas_ingest_finish', {
    p_run_id: a.runId,
    p_status: a.status,
    p_rows_seen: a.counts.rowsSeen,
    p_rows_inserted: a.counts.rowsInserted,
    p_rows_updated: a.counts.rowsUpdated,
    p_rows_unchanged: a.counts.rowsUnchanged,
    p_rows_rejected: a.counts.rowsRejected,
    p_rows_unmatched: a.counts.rowsUnmatched,
    p_cursor: a.cursor,
    // The function accepts NULL (no error); the generated type omits nullability of args.
    p_error_code: a.errorCode as string,
  }));
}

const UpsertProjectsResult = z.array(
  z.strictObject({
    inserted: Count,
    updated: Count,
    unchanged: Count,
    rejected: Count,
    unmatched: Count,
  }),
);

export interface UpsertProjectsOut {
  inserted: number;
  updated: number;
  unchanged: number;
  rejected: number;
  unmatched: number;
}

export async function upsertProjects(
  db: IngestDb,
  runId: string,
  rows: readonly Record<string, unknown>[],
  city: 'MMR' | 'BLR' = 'MMR',
): Promise<UpsertProjectsOut> {
  if (rows.length > 500) throw new IngestError('bad_input');
  const data = parse(
    UpsertProjectsResult,
    unwrap(await db.rpc('noesis_atlas_upsert_projects', { p_run_id: runId, p_rows: rows as Json, p_city: city })),
  );
  const first = data[0];
  if (!first) throw new IngestError('rpc_bad_response');
  return first;
}

/** The run must be a running `osm` run (ingest_begin('osm','manual')); the RPC resolves the source itself. */
export async function upsertMicromarkets(
  db: IngestDb,
  runId: string,
  version: number,
  features: readonly unknown[],
  city: 'MMR' | 'BLR' = 'MMR',
): Promise<number> {
  return parse(
    Count,
    unwrap(
      await db.rpc('noesis_atlas_upsert_micromarkets', {
        p_run_id: runId,
        p_version: version,
        p_features: features as Json,
        p_city: city,
      }),
    ),
  );
}

/** The run must be a running `rbi_hpi` run. */
export async function upsertHpi(db: IngestDb, runId: string, rows: readonly Record<string, unknown>[]): Promise<number> {
  return parse(Count, unwrap(await db.rpc('noesis_atlas_upsert_hpi', { p_run_id: runId, p_rows: rows as Json })));
}

export interface AliasRow {
  kind: string;
  district: string;
  taluka: string;
  name: string;
  slug: string;
}

const ReplaceAliasesResult = z.array(z.strictObject({ deleted: Count, inserted: Count }));

/**
 * Replace the CSV-managed alias rows in one transaction (names are normalised by the database).
 * The run must be a running `osm` run. Migration 20261204000100.
 */
export async function replaceAliases(
  db: IngestDb,
  runId: string,
  note: string,
  rows: readonly AliasRow[],
): Promise<{ deleted: number; inserted: number }> {
  const payload: Json = rows.map((r) => ({ ...r }));
  const data = parse(
    ReplaceAliasesResult,
    unwrap(await db.rpc('noesis_atlas_replace_aliases', { p_run_id: runId, p_note: note, p_rows: payload })),
  );
  const first = data[0];
  if (!first) throw new IngestError('rpc_bad_response');
  return first;
}

/**
 * begin -> work -> finish(ok|error) for the manual loaders; the run is always finished.
 * `work` reports the counts it actually knows; `rowsSeen` defaults to inserted + updated +
 * unchanged. Nothing is assumed to be an insert.
 */
export async function withManualRun<T>(
  db: IngestDb,
  slug: string,
  work: (runId: string) => Promise<{ result: T; counts: Partial<RunCounts> }>,
): Promise<T> {
  const runId = await ingestBegin(db, slug, 'manual');
  let counts = emptyCounts();
  try {
    const out = await work(runId);
    counts = { ...counts, ...out.counts };
    if (out.counts.rowsSeen === undefined) {
      counts.rowsSeen = counts.rowsInserted + counts.rowsUpdated + counts.rowsUnchanged;
    }
    await ingestFinish(db, { runId, status: 'ok', counts, cursor: null, errorCode: null });
    return out.result;
  } catch (err) {
    const code = err instanceof IngestError ? err.code : 'internal_error';
    try {
      await ingestFinish(db, { runId, status: 'error', counts, cursor: null, errorCode: code });
    } catch {
      // The stale-run expiry in ingest_begin recovers the lock.
    }
    throw err;
  }
}

const AssignResult = z.array(z.strictObject({ matched: Count, unmatched: Count, ambiguous: Count }));

export async function assignMicromarkets(
  db: IngestDb,
  sourceId: string,
  onlyUnmatched: boolean,
): Promise<{ matched: number; unmatched: number; ambiguous: number }> {
  const data = parse(
    AssignResult,
    unwrap(await db.rpc('noesis_atlas_assign_micromarkets', { p_source_id: sourceId, p_only_unmatched: onlyUnmatched })),
  );
  const first = data[0];
  if (!first) throw new IngestError('rpc_bad_response');
  return first;
}

export async function normText(db: IngestDb, text: string): Promise<string> {
  return parse(z.string(), unwrap(await db.rpc('noesis_atlas_norm', { p_text: text })));
}
