import 'server-only';
import { createServiceSupabase } from '@noesis/db/service';
import { z } from 'zod';
import { IngestError } from './errors';
import type { RunCounts, RunStatus, RunTrigger } from './types';

/**
 * Typed access to the Atlas RPCs (migration 20261203000300) and the few tables the loaders
 * touch. The generated `Database` type does not describe these yet, so this file holds the only
 * loosely typed seam: a minimal structural client, and Zod validation of every RPC result.
 * Service role: callers (cron route, scripts) must have passed their own checks first.
 */

export interface RpcError {
  message: string;
  code?: string | undefined;
}

export interface RpcResult {
  data: unknown;
  error: RpcError | null;
}

/** Minimal structural view of the Supabase client used by ingestion. */
export interface IngestDb {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<RpcResult>;
  from(table: string): TableApi;
}

export interface TableApi {
  select(columns: string): FilterApi;
  insert(values: Record<string, unknown> | Record<string, unknown>[]): PromiseLike<{ error: RpcError | null }>;
  update(values: Record<string, unknown>): { eq(col: string, v: string): PromiseLike<{ error: RpcError | null }> };
  delete(): { like(col: string, pattern: string): PromiseLike<{ error: RpcError | null }> };
}

export interface FilterApi extends PromiseLike<RpcResult> {
  eq(col: string, v: string): FilterApi;
  is(col: string, v: null): FilterApi;
  order(col: string, opts: { ascending: boolean }): FilterApi;
  range(from: number, to: number): FilterApi;
  limit(n: number): FilterApi;
  maybeSingle(): PromiseLike<RpcResult>;
}

/** Single place where the typed Supabase client is narrowed to the structural interface. */
export function createIngestDb(): IngestDb {
  return createServiceSupabase() as unknown as IngestDb;
}

async function call(db: IngestDb, fn: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await db.rpc(fn, args);
  if (error) {
    // Message may carry server text; only the SQLSTATE-ish code is kept.
    throw new IngestError('rpc_failed');
  }
  return data;
}

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) throw new IngestError('rpc_bad_response');
  return r.data;
}

const Uuid = z.uuid();
const Count = z.number().int().nonnegative();

export async function ingestBegin(db: IngestDb, slug: string, trigger: RunTrigger): Promise<string> {
  return parse(Uuid, await call(db, 'noesis_atlas_ingest_begin', { p_slug: slug, p_trigger: trigger }));
}

export interface FinishArgs {
  runId: string;
  status: RunStatus;
  counts: RunCounts;
  cursor: unknown;
  errorCode: string | null;
}

export async function ingestFinish(db: IngestDb, a: FinishArgs): Promise<void> {
  await call(db, 'noesis_atlas_ingest_finish', {
    p_run_id: a.runId,
    p_status: a.status,
    p_rows_seen: a.counts.rowsSeen,
    p_rows_inserted: a.counts.rowsInserted,
    p_rows_updated: a.counts.rowsUpdated,
    p_rows_unchanged: a.counts.rowsUnchanged,
    p_rows_rejected: a.counts.rowsRejected,
    p_rows_unmatched: a.counts.rowsUnmatched,
    p_cursor: a.cursor ?? null,
    p_error_code: a.errorCode,
  });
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
): Promise<UpsertProjectsOut> {
  if (rows.length > 500) throw new IngestError('bad_input');
  const data = parse(UpsertProjectsResult, await call(db, 'noesis_atlas_upsert_projects', { p_run_id: runId, p_rows: rows }));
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
): Promise<number> {
  return parse(
    Count,
    await call(db, 'noesis_atlas_upsert_micromarkets', { p_run_id: runId, p_version: version, p_features: features }),
  );
}

/** The run must be a running `rbi_hpi` run. */
export async function upsertHpi(db: IngestDb, runId: string, rows: readonly Record<string, unknown>[]): Promise<number> {
  return parse(Count, await call(db, 'noesis_atlas_upsert_hpi', { p_run_id: runId, p_rows: rows }));
}

/** begin -> work -> finish(ok|error) for the manual loaders; the run is always finished. */
export async function withManualRun<T>(
  db: IngestDb,
  slug: string,
  work: (runId: string) => Promise<{ result: T; rows: number }>,
): Promise<T> {
  const runId = await ingestBegin(db, slug, 'manual');
  const counts = { rowsSeen: 0, rowsInserted: 0, rowsUpdated: 0, rowsUnchanged: 0, rowsRejected: 0, rowsUnmatched: 0 };
  try {
    const { result, rows } = await work(runId);
    counts.rowsSeen = rows;
    counts.rowsInserted = rows;
    await ingestFinish(db, { runId, status: 'ok', counts, cursor: null, errorCode: null });
    return result;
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
    await call(db, 'noesis_atlas_assign_micromarkets', { p_source_id: sourceId, p_only_unmatched: onlyUnmatched }),
  );
  const first = data[0];
  if (!first) throw new IngestError('rpc_bad_response');
  return first;
}

export async function normText(db: IngestDb, text: string): Promise<string> {
  return parse(z.string(), await call(db, 'noesis_atlas_norm', { p_text: text }));
}
