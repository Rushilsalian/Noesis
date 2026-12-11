import {
  CatalogReadError,
  createCatalogRunner,
  isHostedCatalogDialect,
  type CatalogErrorCode,
  type HostedCatalogDialect,
} from '@noesis/query-engine/catalog';
import { rowToLoaded } from '@noesis/query-engine/datasources';
import {
  GetScanResponse,
  ImportScanResponse,
  LineageGraph,
  ListScansResponse,
  ParseJobRequest,
  ParseJobResponse,
  PARSE_JOB_MAX_MODULES,
  REPORT_MAX_BYTES,
  SCAN_CONSENT_VERSION,
  ScanStepResponse,
  ScanSummary,
  type ApiErrorCode,
  type CompareScansRequest,
  type CompareScansResponse,
  type CreateScanRequest,
  type ImportScanRequest,
  type MemberRole,
  type PatchScanRequest,
} from '@noesis/shared';
import { sha256Hex } from '../generators';
import {
  assertLineageLimit,
  getLineageEntitlement,
  PlanLimitError,
  type LineageEntitlement,
} from '../entitlements';
import { failResult, okResult, type Result } from '../result';
import { signParseRequest } from './parse-signature';
import type { ScanPorts, Tx } from './ports';

export const SIGNED_DOWNLOAD_SECONDS = 300;
export const CATALOG_URL_SECONDS = 120;
export const PARSE_TIMEOUT_MS = 55_000;
/** A scan with no progress for this long is failed lazily (the cron uses the same threshold). */
export const STALE_MINUTES = 15;
const UPLOAD_TTL_MS = 2 * 60 * 60 * 1000;
/** A parse call holds the claim this long; a later call may take it over (the function itself times out at 55 s). */
export const PARSE_CLAIM_SECONDS = 90;
/** The catalog read holds the `reading` claim this long (route maxDuration is 60 s); a later call may take it over. */
export const READ_CLAIM_SECONDS = 90;
/** Pending (`uploading`) imports per workspace. */
export const MAX_PENDING_IMPORTS = 3;
const IMPORT_RATE = { bucket: 'lineage_import', limit: 20, windowSeconds: 3600 };
/**
 * noesis_rate_limit_hit only accepts windows of 1-3600 s (it raises otherwise, which fails closed), so the
 * per-day cap is a count of the user's hosted scans over the last 24 h, and an hourly limiter bounds bursts and
 * stops deleting scans from being used to get round the count.
 */
const SCAN_HOURLY_RATE = { bucket: 'lineage_scan_hour', limit: 6, windowSeconds: 3600 };
const SCANS_PER_DAY = 20;
const PARSE_PATH = '/api/lineage_parse';

const RANK: Record<MemberRole, number> = { owner: 0, admin: 1, editor: 2, viewer: 3 };
const ACTIVE = "('queued', 'reading', 'parsing')";

export const SCAN_COLUMNS =
  'id, workspace_id, created_by, datasource_id, origin, label, dialect, status, error_code, storage_path, catalog_path, size_bytes, sha256, schema_version, object_count, parse_summary, created_at, finished_at, expires_at';

export interface ScanRow {
  id: string;
  workspace_id: string;
  created_by: string | null;
  datasource_id: string | null;
  origin: 'hosted' | 'upload';
  label: string;
  dialect: string | null;
  status: 'queued' | 'reading' | 'parsing' | 'uploading' | 'ready' | 'failed';
  error_code: string | null;
  storage_path: string;
  catalog_path: string | null;
  size_bytes: number | string | null;
  sha256: string | null;
  schema_version: number;
  object_count: number | null;
  parse_summary: unknown;
  created_at: Date | string;
  finished_at: Date | string | null;
  expires_at: Date | string;
  /** Only selected by the parse claim. */
  parse_started_at?: Date | string | null;
}

const iso = (v: Date | string): string => (v instanceof Date ? v : new Date(v)).toISOString();

export function rowToScanSummary(r: ScanRow): ScanSummary {
  return ScanSummary.parse({
    id: r.id,
    workspaceId: r.workspace_id,
    datasourceId: r.datasource_id,
    origin: r.origin,
    label: r.label,
    dialect: r.dialect,
    status: r.status,
    objectCount: r.object_count,
    errorCode: r.error_code,
    createdAt: iso(r.created_at),
    finishedAt: r.finished_at ? iso(r.finished_at) : null,
    expiresAt: iso(r.expires_at),
  });
}

export const scanStoragePath = (workspaceId: string, id: string): string =>
  `scans/${workspaceId}/${id}.json`;
export const catalogStoragePath = (workspaceId: string, id: string): string =>
  `catalogs/${workspaceId}/${id}.json`;

const notFound = () => failResult(404, 'not_found', 'Scan not found.');
const internal = () => failResult(500, 'internal', 'Something went wrong.');

/** Thrown inside a transaction to abort it with a typed result. */
export class ScanAbort extends Error {
  constructor(readonly result: Result<never>) {
    super('scan_abort');
  }
}

const abort = (status: number, code: ApiErrorCode, message: string): never => {
  throw new ScanAbort(failResult(status, code, message));
};

/** Non-members get 404 (no existence leak); members below `min` get 403. */
export async function requireRole(
  tx: Tx,
  userId: string,
  workspaceId: string,
  min: MemberRole,
): Promise<MemberRole> {
  const res = await tx.query<{ role: MemberRole }>(
    'select role from public.noesis_workspace_members where workspace_id = $1 and user_id = $2',
    [workspaceId, userId],
  );
  const role = res.rows[0]?.role;
  if (!role || !(role in RANK)) return abort(404, 'not_found', 'Scan not found.');
  if (RANK[role] > RANK[min])
    return abort(403, 'forbidden', 'You do not have permission to do this.');
  return role;
}

/** Loads a scan by id under RLS (non-members see nothing); later writes use (id, workspace_id) from the row. */
async function loadScan(tx: Tx, id: string, now: Date): Promise<ScanRow | null> {
  const res = await tx.query<ScanRow>(
    `select ${SCAN_COLUMNS} from public.noesis_lineage_scans where id = $1`,
    [id],
  );
  const row = res.rows[0];
  if (!row) return null;
  // Expired scans are gone to callers even before the cron deletes them.
  return new Date(row.expires_at).getTime() <= now.getTime() ? null : row;
}

/**
 * Fails stale active scans and returns their catalog objects (the row keeps `catalog_path` until the caller has
 * removed the object; the cron sweeps leftovers). The caller deletes the objects after the transaction commits.
 */
async function failStale(tx: Tx, workspaceId: string): Promise<string[]> {
  const res = await tx.query<{ catalog_path: string | null }>(
    `update public.noesis_lineage_scans
        set status = 'failed', error_code = 'stale_timeout', finished_at = now()
      where workspace_id = $1 and status in ${ACTIVE}
        and updated_at < now() - make_interval(mins => $2)
      returning catalog_path`,
    [workspaceId, STALE_MINUTES],
  );
  return res.rows.flatMap((r) => (r.catalog_path ? [r.catalog_path] : []));
}

/** Best effort: the catalog holds module definitions, so it never outlives the scan that read it. */
async function removeCatalogs(ports: ScanPorts, paths: readonly string[]): Promise<void> {
  if (paths.length === 0) return;
  try {
    await ports.storage.remove([...paths]);
  } catch {
    ports.log({ requestId: 'scans', route: 'scans', event: 'catalog_remove_error' });
  }
}

async function markFailed(
  ports: ScanPorts,
  userId: string,
  row: Pick<ScanRow, 'id' | 'workspace_id'>,
  code: string,
): Promise<void> {
  try {
    await ports.withRls(userId, (tx) =>
      tx.query(
        `update public.noesis_lineage_scans
            set status = 'failed', error_code = $3, finished_at = now()
          where id = $1 and workspace_id = $2 and status in ${ACTIVE}`,
        [row.id, row.workspace_id, code],
      ),
    );
  } catch {
    ports.log({ requestId: row.id, route: 'scans', userId, event: 'mark_failed_error' });
  }
}

function dialectForType(type: string): HostedCatalogDialect | null {
  return isHostedCatalogDialect(type) ? type : null;
}

const LINEAGE_DIALECT: Record<HostedCatalogDialect, string> = {
  postgres: 'postgres',
  mysql: 'mysql',
  mssql: 'tsql',
  snowflake: 'snowflake',
};

function isUniqueViolation(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === '23505';
}

/** Runs a transaction body, turning `ScanAbort` into its typed result. */
async function inTx<T>(
  ports: ScanPorts,
  userId: string,
  fn: (tx: Tx) => Promise<Result<T>>,
): Promise<Result<T>> {
  try {
    return await ports.withRls(userId, fn);
  } catch (e) {
    if (e instanceof ScanAbort) return e.result;
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------------------------------------

/**
 * Order (spec 5.3): session and Origin are checked by the handler; then role, plan limits, the per-user free
 * cap (security finding L2), the datasource, and the insert. Throws `PlanLimitError` for the handler to map.
 */
export async function createScan(
  ports: ScanPorts,
  userId: string,
  req: CreateScanRequest,
): Promise<Result<ScanSummary>> {
  const consentVersion = SCAN_CONSENT_VERSION;
  const id = ports.newId();
  const stalePaths: string[] = [];
  const created = await inTx(ports, userId, async (tx) => {
    await requireRole(tx, userId, req.workspaceId, 'editor');
    stalePaths.push(...(await failStale(tx, req.workspaceId)));

    const ent = await assertLineageLimit(tx, req.workspaceId, 'hostedScan', 1, ports.now());
    await assertLineageLimit(tx, req.workspaceId, 'storedScan', 1, ports.now());
    await assertFreeUserCap(tx, userId, ent, ports.now());

    const ds = await ports.loadDatasource(req.workspaceId, req.datasourceId);
    if (ds === 'error') return internal();
    if (!ds) return failResult(404, 'not_found', 'Datasource not found.');
    const dialect = dialectForType(ds.type);
    if (!dialect)
      return failResult(
        422,
        'datasource_type_unsupported',
        'This datasource type cannot be scanned.',
      );
    if (ds.status !== 'active') {
      return failResult(
        409,
        'datasource_inactive',
        'The datasource has not passed its connection test.',
      );
    }

    // A double-click that hits the one-active rule must not use up a daily slot (the unique index still decides races).
    const active = await tx.query(
      `select 1 from public.noesis_lineage_scans where workspace_id = $1 and status in ${ACTIVE} limit 1`,
      [req.workspaceId],
    );
    if (active.rows.length > 0)
      return failResult(409, 'scan_in_progress', 'A scan is already running for this workspace.');

    // Counts attempts, failures included, so a failing datasource cannot be used to burn compute.
    const today = await tx.query<{ n: number }>(
      `select count(*)::int as n from public.noesis_lineage_scans
        where created_by = $1 and origin = 'hosted' and created_at > now() - interval '1 day'`,
      [userId],
    );
    if ((today.rows[0]?.n ?? 0) >= SCANS_PER_DAY) {
      return failResult(429, 'rate_limited', 'Too many scans today. Try again tomorrow.');
    }
    if (
      !(await ports.rateLimit(
        SCAN_HOURLY_RATE.bucket,
        userId,
        SCAN_HOURLY_RATE.limit,
        SCAN_HOURLY_RATE.windowSeconds,
      ))
    ) {
      return failResult(429, 'rate_limited', 'Too many scans this hour. Try again later.');
    }

    const expiresAt = new Date(
      ports.now().getTime() + ent.limits.retentionDays * 86_400_000,
    ).toISOString();
    try {
      const ins = await tx.query<ScanRow>(
        `insert into public.noesis_lineage_scans
           (id, workspace_id, created_by, datasource_id, origin, label, dialect, status, storage_path, catalog_path,
            schema_version, consent_version, expires_at)
         values ($1, $2, $3, $4, 'hosted', $5, $6, 'queued', $7, $8, 1, $9, $10)
         returning ${SCAN_COLUMNS}`,
        [
          id,
          req.workspaceId,
          userId,
          ds.id,
          req.label,
          LINEAGE_DIALECT[dialect],
          scanStoragePath(req.workspaceId, id),
          catalogStoragePath(req.workspaceId, id),
          consentVersion,
          expiresAt,
        ],
      );
      const row = ins.rows[0];
      return row ? okResult(rowToScanSummary(row), 201) : internal();
    } catch (e) {
      if (isUniqueViolation(e)) {
        return failResult(409, 'scan_in_progress', 'A scan is already running for this workspace.');
      }
      throw e;
    }
  });
  await removeCatalogs(ports, stalePaths);
  if (created.ok) {
    await ports.audit({
      workspaceId: req.workspaceId,
      actorId: userId,
      action: 'lineage.scan.create',
      targetId: created.body.id,
      metadata: { consent_version: consentVersion, dialect: created.body.dialect },
    });
  }
  return created;
}

/** Free workspaces: one user cannot multiply the free quota across workspaces. */
async function assertFreeUserCap(
  tx: Tx,
  userId: string,
  ent: LineageEntitlement,
  now: Date,
): Promise<void> {
  if (ent.plan !== 'lineage_free') return;
  // Serialises one user's concurrent creates across workspaces, so the count below cannot be raced.
  await tx.query("select pg_advisory_xact_lock(hashtext('noesis_lineage_user:' || $1::text))", [
    userId,
  ]);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const res = await tx.query<{ n: number | string }>(
    'select public.noesis_lineage_user_free_hosted_scans($1) as n',
    [monthStart],
  );
  const used = Math.max(0, Number(res.rows[0]?.n ?? 0) || 0);
  if (used + 1 > ent.limits.hostedScansPerMonth) {
    throw new PlanLimitError({
      limit: ent.limits.hostedScansPerMonth,
      used,
      plan: ent.plan,
      resetAt: ent.hostedScansResetAt,
    });
  }
}

// ---------------------------------------------------------------------------------------------------------
// Catalog step
// ---------------------------------------------------------------------------------------------------------

interface CatalogFailure {
  status: number;
  apiCode: ApiErrorCode;
  /** Stored in `error_code`; the UI only understands these (see `apps/lineage/lib/client/scan-driver.ts`). */
  storedCode: string;
  message: string;
}

const READ_FAILED = 'The catalog could not be read.';
const UNREACHABLE: CatalogFailure = {
  status: 502,
  apiCode: 'datasource_unreachable',
  storedCode: 'datasource_unreachable',
  message: 'Could not connect to the datasource.',
};
const TIMED_OUT: CatalogFailure = {
  status: 504,
  apiCode: 'query_timeout',
  storedCode: 'query_timeout',
  message: 'Reading the catalog took too long.',
};

/** Exhaustive over `CatalogErrorCode`: adding a code to the query engine fails the type check here. */
const CATALOG_FAILURES = {
  catalog_too_large: {
    status: 413,
    apiCode: 'catalog_too_large',
    storedCode: 'catalog_too_large',
    message: 'This database is too large for a hosted scan. Use the free CLI instead.',
  },
  catalog_timeout: TIMED_OUT,
  query_timeout: TIMED_OUT,
  datasource_auth_failed: {
    status: 502,
    apiCode: 'datasource_auth_failed',
    storedCode: 'datasource_auth_failed',
    message: 'The datasource rejected the credentials.',
  },
  datasource_unreachable: UNREACHABLE,
  blocked_host: UNREACHABLE,
  query_failed: {
    status: 502,
    apiCode: 'query_failed',
    storedCode: 'internal',
    message: READ_FAILED,
  },
  internal: { status: 502, apiCode: 'query_failed', storedCode: 'internal', message: READ_FAILED },
} as const satisfies Record<CatalogErrorCode, CatalogFailure>;

function catalogFailure(e: CatalogReadError): CatalogFailure {
  return CATALOG_FAILURES[e.code];
}

type Claim = { row: ScanRow; maxObjects: number };

/** `reading` then `parsing`. Returns an idempotent result when the step already ran. */
export async function runCatalogStep(
  ports: ScanPorts,
  userId: string,
  scanId: string,
  schemas: readonly string[] | undefined,
): Promise<Result<ScanStepResponse>> {
  // The catalog budget counts from here, so claim, datasource load and connect time are included.
  const startedAt = Date.now();
  const claimed = await inTx<Claim | ScanStepResponse>(ports, userId, async (tx) => {
    const row = await loadScan(tx, scanId, ports.now());
    if (!row) return notFound();
    await requireRole(tx, userId, row.workspace_id, 'editor');
    if (row.origin !== 'hosted')
      return failResult(409, 'validation_failed', 'This scan was not made by a hosted scan.');
    if (row.status === 'parsing')
      return okResult(ScanStepResponse.parse({ scan: rowToScanSummary(row), next: 'parse' }));
    if (row.status === 'ready' || row.status === 'failed') {
      return okResult(ScanStepResponse.parse({ scan: rowToScanSummary(row), next: null }));
    }
    const ent = await getLineageEntitlement(tx, row.workspace_id, ports.now());
    // `queued` is claimed outright. A `reading` scan is only taken over when its last write is older than
    // READ_CLAIM_SECONDS (the invocation that held it was killed at maxDuration); `updated_at` is set by the
    // table trigger. One conditional UPDATE, so exactly one caller wins.
    const upd =
      row.status === 'reading'
        ? await tx.query<ScanRow>(
            `update public.noesis_lineage_scans set status = 'reading'
              where id = $1 and workspace_id = $2 and status = 'reading'
                and updated_at < now() - make_interval(secs => $3) returning ${SCAN_COLUMNS}`,
            [row.id, row.workspace_id, READ_CLAIM_SECONDS],
          )
        : await tx.query<ScanRow>(
            `update public.noesis_lineage_scans set status = 'reading'
              where id = $1 and workspace_id = $2 and status = 'queued' returning ${SCAN_COLUMNS}`,
            [row.id, row.workspace_id],
          );
    const next = upd.rows[0];
    if (!next) return failResult(409, 'scan_in_progress', 'This scan is already being read.');
    return okResult<Claim>({ row: next, maxObjects: ent.limits.maxObjectsPerScan });
  });
  if (!claimed.ok) return claimed;
  if (!('row' in claimed.body)) return okResult(claimed.body);
  const { row, maxObjects } = claimed.body;

  const catalogPath = catalogStoragePath(row.workspace_id, row.id);
  const fail = async (
    status: number,
    code: ApiErrorCode,
    message: string,
    stored: string,
  ): Promise<Result<never>> => {
    await markFailed(ports, userId, row, stored);
    await removeCatalogs(ports, [catalogPath]);
    return failResult(status, code, message);
  };

  if (!row.datasource_id)
    return fail(409, 'datasource_inactive', 'The datasource was deleted.', 'datasource_deleted');
  const dsRow = await ports.loadDatasource(row.workspace_id, row.datasource_id);
  if (dsRow === 'error') return fail(500, 'internal', 'Something went wrong.', 'internal');
  if (!dsRow)
    return fail(409, 'datasource_inactive', 'The datasource was deleted.', 'datasource_deleted');
  const ds = rowToLoaded(dsRow);
  const dialect = ds ? dialectForType(ds.type) : null;
  if (!ds || !dialect) {
    return fail(
      422,
      'datasource_type_unsupported',
      'This datasource type cannot be scanned.',
      'internal',
    );
  }
  if (ds.status !== 'active') {
    return fail(
      409,
      'datasource_inactive',
      'The datasource has not passed its connection test.',
      'datasource_inactive',
    );
  }

  let json: string;
  let objectCount: number;
  try {
    const connector = await ports.getConnector(ds);
    const read = await ports.readCatalog(connector, dialect, {
      schemas: schemas ?? [],
      maxObjects,
      runner: createCatalogRunner(connector, { startedAt }),
    });
    json = read.json;
    objectCount = read.objectCount;
  } catch (e) {
    const f =
      e instanceof CatalogReadError
        ? catalogFailure(e)
        : {
            status: 500,
            apiCode: 'internal' as const,
            message: 'Something went wrong.',
            storedCode: 'internal',
          };
    ports.log({
      requestId: row.id,
      route: 'POST /scans/:id/catalog',
      userId,
      event: `catalog_${f.storedCode}`,
    });
    return fail(f.status, f.apiCode, f.message, f.storedCode);
  }

  const path = catalogPath;
  if (!(await ports.storage.upload(path, json)))
    return fail(500, 'internal', 'Something went wrong.', 'internal');

  const advanced = await ports.withRls(userId, (tx) =>
    tx.query<ScanRow>(
      `update public.noesis_lineage_scans set status = 'parsing', object_count = $3
        where id = $1 and workspace_id = $2 and status = 'reading' returning ${SCAN_COLUMNS}`,
      [row.id, row.workspace_id, objectCount],
    ),
  );
  const parsing = advanced.rows[0];
  if (!parsing) {
    // Lost the reading -> parsing race. If another call already advanced the scan (a takeover wrote the same
    // catalog object), the catalog is theirs: only remove it when the scan is gone or no longer active.
    const current = await ports.withRls(userId, (tx) => loadScan(tx, row.id, ports.now()));
    if (!current || (current.status !== 'parsing' && current.status !== 'ready')) {
      await ports.storage.remove([path]);
    }
    return failResult(409, 'scan_in_progress', 'The scan is no longer active.');
  }
  ports.log({ requestId: row.id, route: 'POST /scans/:id/catalog', userId, event: 'catalog_ok' });
  return okResult(ScanStepResponse.parse({ scan: rowToScanSummary(parsing), next: 'parse' }));
}

// ---------------------------------------------------------------------------------------------------------
// Parse step
// ---------------------------------------------------------------------------------------------------------

/** Full URL of the Python function: the deployment itself on Vercel, `NOESIS_LINEAGE_PARSE_URL` locally. */
export function parseEndpoint(env: Record<string, string | undefined>): string | null {
  const vercel = env.VERCEL_URL?.trim();
  const local = env.NOESIS_LINEAGE_PARSE_URL?.trim();
  const base = vercel ? `https://${vercel}` : local;
  if (!base) return null;
  try {
    const u = new URL(base);
    if (u.pathname.replace(/\/+$/, '').endsWith(PARSE_PATH)) return u.toString();
    u.pathname = PARSE_PATH;
    u.search = '';
    return u.toString();
  } catch {
    return null;
  }
}

export async function runParseStep(
  ports: ScanPorts,
  userId: string,
  scanId: string,
): Promise<Result<ScanStepResponse>> {
  const claimed = await inTx<ScanRow | ScanStepResponse>(ports, userId, async (tx) => {
    const row = await loadScan(tx, scanId, ports.now());
    if (!row) return notFound();
    await requireRole(tx, userId, row.workspace_id, 'editor');
    if (row.origin !== 'hosted')
      return failResult(409, 'validation_failed', 'This scan was not made by a hosted scan.');
    if (row.status === 'ready')
      return okResult(ScanStepResponse.parse({ scan: rowToScanSummary(row), next: null }));
    if (row.status === 'failed') {
      return row.error_code === 'parse_timeout'
        ? failResult(504, 'parse_timeout', 'The scan took too long to parse.')
        : failResult(502, 'parse_failed', 'The scan failed.');
    }
    if (row.status !== 'parsing')
      return failResult(409, 'scan_in_progress', 'The catalog has not been read yet.');
    // Atomic claim: only one call runs the Python function per scan (a second would overwrite the result object).
    const claim = await tx.query<ScanRow>(
      `update public.noesis_lineage_scans
          -- Truncated to ms: node-postgres reads timestamptz into a JS Date (ms), and the final update
          -- compares this value back with parse_started_at = $9 (third security review, High).
          set parse_started_at = date_trunc('milliseconds', now())
        where id = $1 and workspace_id = $2 and status = 'parsing'
          and (parse_started_at is null or parse_started_at < now() - make_interval(secs => $3))
        returning ${SCAN_COLUMNS}, parse_started_at`,
      [row.id, row.workspace_id, PARSE_CLAIM_SECONDS],
    );
    const mine = claim.rows[0];
    if (mine) return okResult(mine);
    // Lost the race (or the scan just finished): answer with the current state, never touch the result object.
    const now = await loadScan(tx, scanId, ports.now());
    if (now?.status === 'ready')
      return okResult(ScanStepResponse.parse({ scan: rowToScanSummary(now), next: null }));
    if (now?.status === 'failed') return failResult(502, 'parse_failed', 'The scan failed.');
    return failResult(409, 'scan_in_progress', 'This scan is already being parsed.');
  });
  if (!claimed.ok) return claimed;
  if (!('workspace_id' in claimed.body)) return okResult(claimed.body);
  const row = claimed.body;

  const fail = async (
    status: number,
    code: ApiErrorCode,
    message: string,
    stored: string,
  ): Promise<Result<never>> => {
    await markFailed(ports, userId, row, stored);
    if (row.catalog_path) await ports.storage.remove([row.catalog_path]);
    return failResult(status, code, message);
  };
  const failParse = (code: 'parse_failed' | 'parse_timeout') =>
    code === 'parse_timeout'
      ? fail(504, 'parse_timeout', 'The scan took too long to parse.', 'parse_timeout')
      : fail(502, 'parse_failed', 'The scan could not be parsed.', 'parse_failed');

  const secret = ports.env.NOESIS_LINEAGE_PARSE_SECRET;
  const endpoint = parseEndpoint(ports.env);
  const dialect = row.dialect;
  if (!secret || !endpoint || !dialect || !row.catalog_path) {
    return fail(500, 'internal', 'Something went wrong.', 'internal');
  }

  const [catalogUrl, upload] = await Promise.all([
    ports.storage.signedDownloadUrl(row.catalog_path, CATALOG_URL_SECONDS),
    ports.storage.signedUploadUrl(row.storage_path, { upsert: true }),
  ]);
  if (!catalogUrl || !upload) return fail(500, 'internal', 'Something went wrong.', 'internal');

  const request = ParseJobRequest.safeParse({
    jobId: row.id,
    dialect,
    catalogUrl,
    resultUploadUrl: upload.url,
    maxModules: PARSE_JOB_MAX_MODULES,
  });
  if (!request.success) return fail(500, 'internal', 'Something went wrong.', 'internal');
  const body = JSON.stringify(request.data);
  const ts = String(Math.floor(ports.now().getTime() / 1000));
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-noesis-timestamp': ts,
    'x-noesis-signature': signParseRequest(secret, ts, body),
  };
  const bypass = ports.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim();
  if (bypass) headers['x-vercel-protection-bypass'] = bypass;

  let response: Response;
  try {
    response = await ports.fetch(endpoint, {
      method: 'POST',
      headers,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(PARSE_TIMEOUT_MS),
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
    ports.log({
      requestId: row.id,
      route: 'POST /scans/:id/parse',
      userId,
      event: timedOut ? 'parse_timeout' : 'parse_unreachable',
    });
    return failParse(timedOut ? 'parse_timeout' : 'parse_failed');
  }
  // 400/401/413/500 bodies are `{error}`, not a ParseJobResponse: check the status first.
  if (response.status !== 200) {
    ports.log({
      requestId: row.id,
      route: 'POST /scans/:id/parse',
      userId,
      event: `parse_http_${response.status}`,
    });
    return failParse(response.status === 504 ? 'parse_timeout' : 'parse_failed');
  }
  let parsed: ReturnType<typeof ParseJobResponse.safeParse>;
  try {
    parsed = ParseJobResponse.safeParse(await response.json());
  } catch {
    return failParse('parse_failed');
  }
  if (!parsed.success || parsed.data.jobId !== row.id) return failParse('parse_failed');
  const job = parsed.data;
  if (!job.ok) return failParse(job.errorCode ?? 'parse_failed');
  if (!job.sha256 || !job.sizeBytes) {
    await ports.storage.remove([row.storage_path]);
    return failParse('parse_failed');
  }

  const bytes = await ports.storage.download(row.storage_path);
  if (!bytes) return failParse('parse_failed');
  const discardResult = async () => {
    await ports.storage.remove([row.storage_path]);
    return failParse('parse_failed');
  };
  if (
    bytes.byteLength > REPORT_MAX_BYTES ||
    bytes.byteLength !== job.sizeBytes ||
    sha256Hex(bytes) !== job.sha256
  ) {
    ports.log({
      requestId: row.id,
      route: 'POST /scans/:id/parse',
      userId,
      event: 'parse_sha_mismatch',
    });
    return discardResult();
  }
  let graphRaw: unknown;
  try {
    graphRaw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return discardResult();
  }
  const graph = LineageGraph.safeParse(graphRaw);
  if (!graph.success) return discardResult();

  // The catalog holds module definitions: delete it as soon as the result is verified (best effort; the cron sweeps).
  const catalogRemoved = await ports.storage.remove([row.catalog_path]);

  const done = await ports.withRls(userId, (tx) =>
    tx.query<ScanRow>(
      `update public.noesis_lineage_scans
          set status = 'ready', size_bytes = $3, sha256 = $4, object_count = $5, parse_summary = $6::jsonb,
              schema_version = $7, finished_at = now(), catalog_path = $8
        where id = $1 and workspace_id = $2 and status = 'parsing' and parse_started_at = $9
        returning ${SCAN_COLUMNS}`,
      [
        row.id,
        row.workspace_id,
        bytes.byteLength,
        job.sha256,
        graph.data.nodes.length,
        JSON.stringify(job.parseSummary),
        graph.data.schemaVersion,
        catalogRemoved ? null : row.catalog_path,
        row.parse_started_at ?? null,
      ],
    ),
  );
  const ready = done.rows[0];
  if (!ready) {
    // Never remove the result object here: a lost update must not delete a result another call has committed.
    return failResult(409, 'scan_in_progress', 'The scan is no longer active.');
  }
  ports.log({ requestId: row.id, route: 'POST /scans/:id/parse', userId, event: 'parse_ok' });
  return okResult(ScanStepResponse.parse({ scan: rowToScanSummary(ready), next: null }));
}

// ---------------------------------------------------------------------------------------------------------
// Read, list, patch, delete
// ---------------------------------------------------------------------------------------------------------

async function withDownload(ports: ScanPorts, row: ScanRow): Promise<GetScanResponse> {
  const summary = rowToScanSummary(row);
  if (row.status !== 'ready') return GetScanResponse.parse({ scan: summary });
  const url = await ports.storage.signedDownloadUrl(row.storage_path, SIGNED_DOWNLOAD_SECONDS);
  if (!url) return GetScanResponse.parse({ scan: summary });
  return GetScanResponse.parse({
    scan: summary,
    downloadUrl: url,
    expiresAt: new Date(ports.now().getTime() + SIGNED_DOWNLOAD_SECONDS * 1000).toISOString(),
  });
}

export async function getScan(
  ports: ScanPorts,
  userId: string,
  id: string,
): Promise<Result<GetScanResponse>> {
  const row = await inTx<ScanRow>(ports, userId, async (tx) => {
    const found = await loadScan(tx, id, ports.now());
    return found ? okResult(found) : notFound();
  });
  if (!row.ok) return row;
  const res = await withDownload(ports, row.body);
  if (row.body.status === 'ready' && !res.downloadUrl) return internal();
  return okResult(res);
}

export async function listScans(
  ports: ScanPorts,
  userId: string,
  workspaceId: string,
): Promise<Result<ListScansResponse>> {
  const stalePaths: string[] = [];
  const listed = await inTx(ports, userId, async (tx) => {
    const role = await requireRole(tx, userId, workspaceId, 'viewer');
    if (RANK[role] <= RANK.editor) stalePaths.push(...(await failStale(tx, workspaceId)));
    const res = await tx.query<ScanRow>(
      `select ${SCAN_COLUMNS} from public.noesis_lineage_scans
        where workspace_id = $1 and expires_at > now()
        order by created_at desc limit 100`,
      [workspaceId],
    );
    return okResult({ scans: res.rows.map(rowToScanSummary) });
  });
  await removeCatalogs(ports, stalePaths);
  return listed;
}

export async function patchScan(
  ports: ScanPorts,
  userId: string,
  id: string,
  patch: PatchScanRequest,
): Promise<Result<ScanSummary>> {
  return inTx(ports, userId, async (tx) => {
    const row = await loadScan(tx, id, ports.now());
    if (!row) return notFound();
    await requireRole(tx, userId, row.workspace_id, 'editor');
    const upd = await tx.query<ScanRow>(
      `update public.noesis_lineage_scans set label = $3
        where id = $1 and workspace_id = $2 returning ${SCAN_COLUMNS}`,
      [row.id, row.workspace_id, patch.label],
    );
    const next = upd.rows[0];
    return next ? okResult(rowToScanSummary(next)) : notFound();
  });
}

/** Removes the Storage objects first, then the row. */
export async function deleteScan(
  ports: ScanPorts,
  userId: string,
  id: string,
): Promise<Result<{ deleted: true }>> {
  const found = await inTx<ScanRow>(ports, userId, async (tx) => {
    const row = await loadScan(tx, id, ports.now());
    if (!row) return notFound();
    await requireRole(tx, userId, row.workspace_id, 'editor');
    return okResult(row);
  });
  if (!found.ok) return found;
  const row = found.body;
  const paths = [row.storage_path, ...(row.catalog_path ? [row.catalog_path] : [])];
  if (!(await ports.storage.remove(paths))) return internal();
  await ports.withRls(userId, (tx) =>
    tx.query('delete from public.noesis_lineage_scans where id = $1 and workspace_id = $2', [
      row.id,
      row.workspace_id,
    ]),
  );
  await ports.audit({
    workspaceId: row.workspace_id,
    actorId: userId,
    action: 'lineage.scan.delete',
    targetId: row.id,
    metadata: { origin: row.origin },
  });
  return okResult({ deleted: true });
}

// ---------------------------------------------------------------------------------------------------------
// Import (CLI lineage.json as a stored scan) and compare
// ---------------------------------------------------------------------------------------------------------

/**
 * Counts as a stored scan, not a hosted scan. The row is inserted as `uploading` (never an active scan); pending rows
 * already count toward the stored-scan limit, so the slot is reserved here under the workspace lock. `complete`
 * flips it to `ready`, or to `failed` with `invalid_graph`.
 */
export async function importScan(
  ports: ScanPorts,
  userId: string,
  req: ImportScanRequest,
): Promise<Result<ImportScanResponse>> {
  const id = ports.newId();
  const created = await inTx<ScanRow>(ports, userId, async (tx) => {
    await requireRole(tx, userId, req.workspaceId, 'editor');
    // Takes the workspace lock; pending `uploading` rows already count as stored scans in the usage function.
    const ent = await assertLineageLimit(tx, req.workspaceId, 'storedScan', 1, ports.now());
    const pending = await tx.query<{ n: number | string }>(
      `select count(*) as n from public.noesis_lineage_scans
        where workspace_id = $1 and origin = 'upload' and status = 'uploading'`,
      [req.workspaceId],
    );
    if (Number(pending.rows[0]?.n ?? 0) >= MAX_PENDING_IMPORTS) {
      return failResult(
        429,
        'rate_limited',
        'Too many uploads are waiting. Finish or delete them first.',
      );
    }
    if (
      !(await ports.rateLimit(
        IMPORT_RATE.bucket,
        userId,
        IMPORT_RATE.limit,
        IMPORT_RATE.windowSeconds,
      ))
    ) {
      return failResult(429, 'rate_limited', 'Too many imports. Try again later.');
    }
    const expiresAt = new Date(
      ports.now().getTime() + ent.limits.retentionDays * 86_400_000,
    ).toISOString();
    const ins = await tx.query<ScanRow>(
      `insert into public.noesis_lineage_scans
         (id, workspace_id, created_by, origin, label, status, storage_path, size_bytes, sha256, schema_version,
          object_count, expires_at)
       values ($1, $2, $3, 'upload', $4, 'uploading', $5, $6, $7, $8, $9, $10)
       returning ${SCAN_COLUMNS}`,
      [
        id,
        req.workspaceId,
        userId,
        req.label,
        scanStoragePath(req.workspaceId, id),
        req.sizeBytes,
        req.sha256,
        req.schemaVersion,
        req.objectCount,
        expiresAt,
      ],
    );
    const row = ins.rows[0];
    return row ? okResult(row, 201) : internal();
  });
  if (!created.ok) return created;
  const row = created.body;
  // One-shot URL: the browser cannot overwrite the object after it uploaded (and completed) once.
  const signed = await ports.storage.signedUploadUrl(row.storage_path, { upsert: false });
  if (!signed) {
    await ports.withRls(userId, (tx) =>
      tx.query('delete from public.noesis_lineage_scans where id = $1 and workspace_id = $2', [
        row.id,
        row.workspace_id,
      ]),
    );
    return internal();
  }
  await ports.audit({
    workspaceId: req.workspaceId,
    actorId: userId,
    action: 'lineage.scan.import',
    targetId: id,
    metadata: { size_bytes: req.sizeBytes },
  });
  return okResult(
    ImportScanResponse.parse({
      scan: rowToScanSummary(row),
      uploadUrl: signed.url,
      uploadToken: signed.token,
      expiresAt: new Date(ports.now().getTime() + UPLOAD_TTL_MS).toISOString(),
    }),
    201,
  );
}

/** Verifies the uploaded object (size, sha256, graph schema); on failure deletes the object and records `invalid_graph`. */
export async function completeImport(
  ports: ScanPorts,
  userId: string,
  id: string,
): Promise<Result<ScanSummary>> {
  const found = await inTx<ScanRow>(ports, userId, async (tx) => {
    const row = await loadScan(tx, id, ports.now());
    if (!row) return notFound();
    await requireRole(tx, userId, row.workspace_id, 'editor');
    return okResult(row);
  });
  if (!found.ok) return found;
  const row = found.body;
  if (row.origin !== 'upload')
    return failResult(409, 'validation_failed', 'This scan was not imported.');
  if (row.status === 'ready') return okResult(rowToScanSummary(row));
  if (row.status === 'failed') return failResult(400, 'invalid_graph', 'The upload was rejected.');
  if (row.status !== 'uploading')
    return failResult(409, 'validation_failed', 'This scan is not waiting for an upload.');

  const reject = async (
    status: number,
    code: ApiErrorCode,
    message: string,
  ): Promise<Result<never>> => {
    await ports.storage.remove([row.storage_path]);
    await ports.withRls(userId, (tx) =>
      tx.query(
        `update public.noesis_lineage_scans set status = 'failed', error_code = 'invalid_graph', finished_at = now()
          where id = $1 and workspace_id = $2 and status = 'uploading'`,
        [row.id, row.workspace_id],
      ),
    );
    return failResult(status, code, message);
  };

  const bytes = await ports.storage.download(row.storage_path);
  if (!bytes)
    return failResult(400, 'validation_failed', 'Upload not found. Upload the file first.');
  if (bytes.byteLength > REPORT_MAX_BYTES)
    return reject(413, 'payload_too_large', 'Uploaded file is too large.');
  if (bytes.byteLength !== Number(row.size_bytes))
    return reject(400, 'invalid_graph', 'Uploaded file size does not match.');
  if (sha256Hex(bytes) !== row.sha256)
    return reject(400, 'invalid_graph', 'Uploaded file checksum does not match.');
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return reject(400, 'invalid_graph', 'Uploaded file is not valid JSON.');
  }
  const graph = LineageGraph.safeParse(raw);
  if (!graph.success)
    return reject(400, 'invalid_graph', 'Uploaded file is not a valid lineage graph.');

  const done = await inTx<ScanRow>(ports, userId, async (tx) => {
    // No limit re-check: the slot was reserved (and counted) when the pending row was inserted.
    const upd = await tx.query<ScanRow>(
      `update public.noesis_lineage_scans
          set status = 'ready', object_count = $3, schema_version = $4, finished_at = now()
        where id = $1 and workspace_id = $2 and status = 'uploading'
        returning ${SCAN_COLUMNS}`,
      [row.id, row.workspace_id, graph.data.nodes.length, graph.data.schemaVersion],
    );
    const next = upd.rows[0];
    return next ? okResult(next) : notFound();
  });
  if (!done.ok) return done;
  return okResult(rowToScanSummary(done.body));
}

/** Compare of two stored scans is a plan feature (`storedCompare`); answered with two short-lived signed URLs. */
export async function compareScans(
  ports: ScanPorts,
  userId: string,
  req: CompareScansRequest,
): Promise<Result<CompareScansResponse>> {
  const rows = await inTx<[ScanRow, ScanRow]>(ports, userId, async (tx) => {
    await requireRole(tx, userId, req.workspaceId, 'viewer');
    await assertLineageLimit(tx, req.workspaceId, 'storedCompare', 1, ports.now());
    const a = await loadScan(tx, req.a, ports.now());
    const b = await loadScan(tx, req.b, ports.now());
    if (!a || !b || a.workspace_id !== req.workspaceId || b.workspace_id !== req.workspaceId)
      return notFound();
    if (a.status !== 'ready' || b.status !== 'ready') {
      return failResult(409, 'validation_failed', 'Both scans must be ready.');
    }
    return okResult<[ScanRow, ScanRow]>([a, b]);
  });
  if (!rows.ok) return rows;
  const [a, b] = await Promise.all([
    withDownload(ports, rows.body[0]),
    withDownload(ports, rows.body[1]),
  ]);
  if (!a.downloadUrl || !b.downloadUrl) return internal();
  return okResult({ a, b });
}
