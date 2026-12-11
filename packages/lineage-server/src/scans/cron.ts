import { createServiceSupabase } from '@noesis/db/service';
import { isCronAuthorized } from '../cleanup';
import { jsonError, jsonOk, logEvent, newRequestId } from '../http';
import { createServiceStorage, type ScanStorage } from './ports';
import { STALE_MINUTES } from './service';

const HOUR = 60 * 60 * 1000;
const BATCH = 200;
/** id lookups use `in.(...)` in the query string; 100 UUIDs keep it well under 8 KB. */
const LOOKUP_CHUNK = 100;
const SCAN_FILE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.json$/;
const FOLDERS = 100;
const FILES = 500;
/** An import row nobody uploaded to (`uploading` for 3 hours). */
const PENDING_UPLOAD_MS = 3 * HOUR;
const FAILED_RESULT_LOOKBACK_MS = 72 * HOUR;
const CATALOG_MAX_AGE_MS = HOUR;
const ORPHAN_MAX_AGE_MS = 3 * HOUR;
/** A failed scan's result object is dead weight once the (50 s) parse budget is long over. */
const FAILED_RESULT_MAX_AGE_MS = 10 * 60 * 1000;
const WALL_CLOCK_MS = 20_000;

type Result = PromiseLike<{ data: unknown; error: unknown }>;
/** The slice of the service-role client the cron uses (kept structural: the generated types may lag the migration). */
export interface CronQuery extends Result {
  select(columns: string): CronQuery;
  update(values: Record<string, unknown>): CronQuery;
  delete(): CronQuery;
  eq(column: string, value: unknown): CronQuery;
  lt(column: string, value: string): CronQuery;
  gt(column: string, value: string): CronQuery;
  order(column: string, options: { ascending: boolean }): CronQuery;
  not(column: string, op: 'is', value: null): CronQuery;
  in(column: string, values: string[]): CronQuery;
  limit(n: number): CronQuery;
}
export interface CronDb {
  rpc(fn: string, args: Record<string, unknown>): Result;
  from(table: string): CronQuery;
}

export interface ScansCronCounts {
  failedStale: number;
  catalogsRemoved: number;
  expiredScans: number;
  pendingUploads: number;
  failedResults: number;
  orphanResults: number;
}

export interface ScansCronDeps {
  db: CronDb;
  storage: ScanStorage;
  now: () => number;
}

const TABLE = 'noesis_lineage_scans';

type PathRow = { id: string; storage_path: string; catalog_path: string | null };

async function deleteRows(deps: ScansCronDeps, rows: PathRow[]): Promise<number> {
  if (rows.length === 0) return 0;
  const paths = rows.flatMap((r) => [r.storage_path, ...(r.catalog_path ? [r.catalog_path] : [])]);
  // Objects first: a row is only deleted once its objects are gone.
  if (!(await deps.storage.remove(paths))) return 0;
  let deleted = 0;
  for (let i = 0; i < rows.length; i += LOOKUP_CHUNK) {
    const chunk = rows.slice(i, i + LOOKUP_CHUNK);
    const { error } = await deps.db
      .from(TABLE)
      .delete()
      .in(
        'id',
        chunk.map((r) => r.id),
      );
    if (!error) deleted += chunk.length;
  }
  return deleted;
}

/** Every object under `<root>/<folder>/` (all folders, all pages). Folders are collected first: removals shift offsets. */
async function listAllObjects(
  deps: ScansCronDeps,
  root: string,
  deadline: number,
): Promise<{ path: string; createdAt: string | null }[]> {
  const folderNames: string[] = [];
  for (let fo = 0; deps.now() < deadline; fo += FOLDERS) {
    const page = await deps.storage.list(root, FOLDERS, fo);
    if (!page || page.length === 0) break;
    folderNames.push(...page.map((f) => f.name));
    if (page.length < FOLDERS) break;
  }
  const out: { path: string; createdAt: string | null }[] = [];
  for (const folder of folderNames) {
    for (let io = 0; deps.now() < deadline; io += FILES) {
      const files = await deps.storage.list(`${root}/${folder}`, FILES, io);
      if (!files || files.length === 0) break;
      out.push(
        ...files.map((f) => ({ path: `${root}/${folder}/${f.name}`, createdAt: f.createdAt })),
      );
      if (files.length < FILES) break;
    }
  }
  return out;
}

const olderThan = (createdAt: string | null, cutoff: number): boolean =>
  createdAt !== null && new Date(createdAt).getTime() < cutoff;

async function removeInBatches(deps: ScansCronDeps, paths: string[]): Promise<number> {
  let removed = 0;
  for (let i = 0; i < paths.length; i += FILES) {
    const batch = paths.slice(i, i + FILES);
    if (await deps.storage.remove(batch)) removed += batch.length;
  }
  return removed;
}

/** Catalogs hold module definitions and must not outlive an hour, whether or not a row still points at them. */
async function sweepCatalogs(deps: ScansCronDeps, deadline: number): Promise<number> {
  const cutoff = deps.now() - CATALOG_MAX_AGE_MS;
  const all = await listAllObjects(deps, 'catalogs', deadline);
  const removed = await removeInBatches(
    deps,
    all.filter((f) => olderThan(f.createdAt, cutoff)).map((f) => f.path),
  );
  await deps.db
    .from(TABLE)
    .update({ catalog_path: null })
    .not('catalog_path', 'is', null)
    .lt('created_at', new Date(cutoff).toISOString());
  return removed;
}

/** Result objects with no scan row (a parse that finished after its scan was deleted, an abandoned upload). */
async function sweepOrphanResults(deps: ScansCronDeps, deadline: number): Promise<number> {
  const cutoff = deps.now() - ORPHAN_MAX_AGE_MS;
  // Only `<uuid>.json` names: one malformed name would fail the uuid cast for its whole batch forever.
  const old = (await listAllObjects(deps, 'scans', deadline)).filter(
    (f) => olderThan(f.createdAt, cutoff) && SCAN_FILE.test(f.path.split('/').pop() ?? ''),
  );
  const orphans: string[] = [];
  for (let i = 0; i < old.length; i += LOOKUP_CHUNK) {
    const batch = old.slice(i, i + LOOKUP_CHUNK);
    const ids = batch.map((f) => (f.path.split('/').pop() ?? '').replace(/\.json$/, ''));
    const found = await deps.db.from(TABLE).select('id').in('id', ids).limit(LOOKUP_CHUNK);
    // If the lookup fails, delete nothing from this batch.
    if (found.error || !Array.isArray(found.data)) continue;
    const have = new Set((found.data as { id: string }[]).map((r) => r.id));
    batch.forEach((f, j) => {
      if (!have.has(ids[j] ?? '')) orphans.push(f.path);
    });
  }
  return removeInBatches(deps, orphans);
}

export async function runScansCron(deps: ScansCronDeps): Promise<ScansCronCounts> {
  const deadline = deps.now() + WALL_CLOCK_MS;
  const counts: ScansCronCounts = {
    failedStale: 0,
    catalogsRemoved: 0,
    expiredScans: 0,
    pendingUploads: 0,
    failedResults: 0,
    orphanResults: 0,
  };

  // The function fails the stale scans, nulls their `catalog_path` and returns the old paths (nulls possible).
  const stale = await deps.db.rpc('noesis_lineage_fail_stale_scans', { p_minutes: STALE_MINUTES });
  if (!stale.error && Array.isArray(stale.data)) {
    const rows = stale.data as { catalog_path: string | null }[];
    counts.failedStale = rows.length;
    const paths = rows.flatMap((r) =>
      typeof r.catalog_path === 'string' && r.catalog_path ? [r.catalog_path] : [],
    );
    for (let i = 0; i < paths.length; i += FILES)
      await deps.storage.remove(paths.slice(i, i + FILES));
  }

  counts.catalogsRemoved = await sweepCatalogs(deps, deadline);

  const expired = await deps.db
    .from(TABLE)
    .select('id, storage_path, catalog_path')
    .lt('expires_at', new Date(deps.now()).toISOString())
    .limit(BATCH);
  if (!expired.error && Array.isArray(expired.data)) {
    counts.expiredScans = await deleteRows(deps, expired.data as PathRow[]);
  }

  const pending = await deps.db
    .from(TABLE)
    .select('id, storage_path, catalog_path')
    .eq('origin', 'upload')
    .eq('status', 'uploading')
    .lt('created_at', new Date(deps.now() - PENDING_UPLOAD_MS).toISOString())
    .limit(BATCH);
  if (!pending.error && Array.isArray(pending.data)) {
    counts.pendingUploads = await deleteRows(deps, pending.data as PathRow[]);
  }

  // Failed scans keep their row (the user sees the error) but not a stray result object.
  const failed = await deps.db
    .from(TABLE)
    .select('id, storage_path, catalog_path')
    .eq('status', 'failed')
    .lt('finished_at', new Date(deps.now() - FAILED_RESULT_MAX_AGE_MS).toISOString())
    // Failed rows stay until they expire: look back 3 days (the cron runs daily) so old, already
    // cleaned rows do not crowd out newer ones.
    .gt('finished_at', new Date(deps.now() - FAILED_RESULT_LOOKBACK_MS).toISOString())
    .order('finished_at', { ascending: false })
    .limit(BATCH);
  if (!failed.error && Array.isArray(failed.data) && failed.data.length > 0) {
    counts.failedResults = await removeInBatches(
      deps,
      (failed.data as PathRow[]).map((r) => r.storage_path),
    );
  }

  counts.orphanResults = await sweepOrphanResults(deps, deadline);
  return counts;
}

const ROUTE = 'GET /api/cron/lineage-scans';

/** `CRON_SECRET`-protected daily job (03:15): fail stale scans, delete old catalogs, delete expired scans. */
export function createScansCronHandlers(deps?: Partial<ScansCronDeps>) {
  return {
    async GET(request: Request): Promise<Response> {
      const requestId = newRequestId();
      if (!isCronAuthorized(request))
        return jsonError(401, 'unauthenticated', 'Unauthorized.', requestId);
      try {
        const counts = await runScansCron({
          db: deps?.db ?? (createServiceSupabase() as unknown as CronDb),
          storage: deps?.storage ?? createServiceStorage(),
          now: deps?.now ?? Date.now,
        });
        logEvent({ requestId, route: ROUTE, event: `scans_cron_${JSON.stringify(counts)}` });
        return jsonOk(counts, 200, requestId);
      } catch {
        logEvent({ requestId, route: ROUTE, event: 'scans_cron_failed' });
        return jsonError(500, 'internal', 'Something went wrong.', requestId);
      }
    },
  };
}
