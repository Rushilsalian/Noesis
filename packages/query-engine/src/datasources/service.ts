import type { GetConnector, LoadedDatasource } from '../types';
import { DatasourceError } from '../connectors/errors';
import type { TestSession } from '../connectors/session';
import { introspectSchema } from '../introspect/introspect';
import { NetError, privateHostsAllowed } from '../net/guard';
import { checkReadOnly } from '../readonly/check';
import { SecretError, encryptSecret } from '../secrets/crypto';
import type { Keyring } from '../secrets/crypto';
import {
  DatasourceConfig,
  EMBED_ERRORS,
  SchemaResponse,
  TestDatasourceResponse,
  canAcceptWriteAccess,
  type ApiErrorCode,
  type CreateDatasourceRequest,
  type MemberRole,
  type UpdateDatasourceRequest,
  type DatasourceSummary,
} from '@noesis/shared';
import type { Json, TablesUpdate } from '@noesis/db/types';
import { fail, ok, type DsResult } from './result';
import { DATASOURCE_SCHEMA_LIMIT, DATASOURCE_TEST_LIMIT, type RateLimitSpec } from './rate-limit';
import { DATASOURCE_COLUMNS, rowToLoaded, rowToSummary, type Db, type DatasourceRow } from './store';

/**
 * Host-app specifics injected into the shared datasource service. The console wires them to its Embed
 * helpers; the Lineage app wires its own (and adds the plan-limit lock). Keeping them as ports means this
 * package depends on no app code.
 */
export interface DatasourcePorts {
  /** Non-members must yield a `not_found` result, members below `min` a `forbidden` one. */
  requireRole: (
    db: Db,
    userId: string,
    workspaceId: string,
    min: MemberRole,
  ) => Promise<{ ok: true; role: MemberRole } | { ok: false; result: DsResult<never> }>;
  /** A 429 result when a limit is hit or the limiter is unavailable, otherwise null. */
  enforceRateLimit: (spec: RateLimitSpec, userId: string, workspaceId: string) => Promise<DsResult<never> | null>;
  /** True when re-pointing this datasource would break an embeddable dataset (fail closed on errors). */
  datasourceHasTenantTypeProblem: (db: Db, ds: LoadedDatasource) => Promise<boolean>;
  /**
   * Optional wrapper around the non-demo create path (after role and config checks). The Lineage app uses it to
   * hold the plan-limit advisory lock while the insert commits.
   */
  withCreateLock?: <T>(workspaceId: string, run: () => Promise<T>) => Promise<T>;
}

export interface DatasourceDeps {
  db: Db;
  now: () => Date;
  newId: () => string;
  env: Record<string, string | undefined>;
  keyring: () => Keyring;
  getConnector: GetConnector;
  openTestSession: (ds: LoadedDatasource) => Promise<TestSession>;
  assertHostAllowed: (host: string, user?: string) => Promise<void>;
  log: (e: { requestId: string; route: string; userId?: string; event: string }) => void;
}

export type DatasourceCoreDeps = DatasourceDeps & DatasourcePorts;

export interface Ctx {
  userId: string;
  requestId: string;
  route: string;
}

const SCHEMA_CACHE_TTL_MS = 10 * 60_000;
const NOT_FOUND = fail('not_found');
const INTERNAL = fail('internal');

function codeResult(code: ApiErrorCode): DsResult<never> {
  return code in EMBED_ERRORS ? fail(code) : INTERNAL;
}

/** Maps a connector/net error to a typed failure; unknown errors become `internal`. */
function errorToCode(e: unknown): ApiErrorCode {
  if (e instanceof DatasourceError) return e.code === 'internal' ? 'internal' : e.code;
  if (e instanceof NetError) return e.code === 'blocked_host' ? 'blocked_host' : 'datasource_unreachable';
  return 'internal';
}

async function audit(
  deps: DatasourceCoreDeps,
  ctx: Ctx,
  workspaceId: string,
  action: string,
  targetId: string,
  metadata: Record<string, string | number | boolean | null>,
): Promise<void> {
  try {
    await deps.db.from('noesis_audit_log').insert({
      workspace_id: workspaceId,
      actor_id: ctx.userId,
      action,
      target_type: 'datasource',
      target_id: targetId,
      metadata,
    });
  } catch {
    deps.log({ requestId: ctx.requestId, route: ctx.route, userId: ctx.userId, event: 'audit_failed' });
  }
}

/** Loads by id, then checks membership. Non-members get 404 (no existence leak). */
async function loadForEditor(
  deps: DatasourceCoreDeps,
  ctx: Ctx,
  id: string,
): Promise<{ row: DatasourceRow } | { fail: DsResult<never> }> {
  const { data, error } = await deps.db.from('noesis_datasources').select(DATASOURCE_COLUMNS).eq('id', id).maybeSingle();
  if (error) {
    deps.log({ requestId: ctx.requestId, route: ctx.route, userId: ctx.userId, event: 'db_error' });
    return { fail: INTERNAL };
  }
  if (!data) return { fail: NOT_FOUND };
  const row = data;
  const access = await deps.requireRole(deps.db, ctx.userId, row.workspace_id, 'editor');
  if (!access.ok) return { fail: access.result };
  return { row };
}

/** Server-side config rules beyond Zod. Returns an error result or null. */
async function checkConfig(deps: DatasourceCoreDeps, config: DatasourceConfig): Promise<DsResult<never> | null> {
  if (config.type === 'demo' || config.type === 'bigquery') return null;
  if (config.type === 'mssql' && config.trustServerCertificate && !privateHostsAllowed(deps.env)) {
    return fail('validation_failed', [
      { path: 'config.trustServerCertificate', message: 'trustServerCertificate is only allowed for local development.' },
    ]);
  }
  try {
    await deps.assertHostAllowed(config.host, config.user);
  } catch (e) {
    return errorToCode(e) === 'blocked_host' ? codeResult('blocked_host') : INTERNAL;
  }
  return null;
}

export async function listDatasources(deps: DatasourceCoreDeps, ctx: Ctx, workspaceId: string) {
  const access = await deps.requireRole(deps.db, ctx.userId, workspaceId, 'editor');
  if (!access.ok) return access.result;
  const { data, error } = await deps.db
    .from('noesis_datasources')
    .select(DATASOURCE_COLUMNS)
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: true });
  if (error) return INTERNAL;
  return ok({ datasources: (data ?? []).map(rowToSummary) });
}

export async function createDatasource(deps: DatasourceCoreDeps, ctx: Ctx, req: CreateDatasourceRequest) {
  const access = await deps.requireRole(deps.db, ctx.userId, req.workspaceId, 'editor');
  if (!access.ok) return access.result;

  if (req.config.type === 'demo') {
    const existing = await findDemo(deps, req.workspaceId);
    if (existing === 'error') return INTERNAL;
    if (existing) return ok({ datasource: rowToSummary(existing) }, 200);
    const id = deps.newId();
    const ins = await deps.db
      .from('noesis_datasources')
      .insert({
        id,
        workspace_id: req.workspaceId,
        name: req.name,
        type: 'demo',
        status: 'pending',
        config: req.config,
        secret_ciphertext: null,
        config_version: 1,
      })
      .select(DATASOURCE_COLUMNS)
      .single();
    if (ins.error?.code === '23505') {
      const again = await findDemo(deps, req.workspaceId);
      return again && again !== 'error' ? ok({ datasource: rowToSummary(again) }, 200) : INTERNAL;
    }
    if (ins.error || !ins.data) return INTERNAL;
    await audit(deps, ctx, req.workspaceId, 'datasource.create', id, { type: 'demo' });
    return ok({ datasource: rowToSummary(ins.data) }, 201);
  }

  const bad = await checkConfig(deps, req.config);
  if (bad) return bad;
  // Accepting a write-capable login is an admin decision (editors cannot widen the blast radius).
  const acceptWriteAccess = req.acceptWriteAccess === true;
  if (acceptWriteAccess) {
    const admin = await deps.requireRole(deps.db, ctx.userId, req.workspaceId, 'admin');
    if (!admin.ok) return admin.result;
  }

  const insertRow = async (): Promise<DsResult<{ datasource: DatasourceSummary }>> => {
    const id = deps.newId();
    let ciphertext: string;
    let keyVersion: number;
    try {
      const keyring = deps.keyring();
      ciphertext = encryptSecret(req.secret?.password ?? '', { datasourceId: id, workspaceId: req.workspaceId }, keyring);
      keyVersion = keyring.current.version;
    } catch (e) {
      // Key missing/invalid: datasource creation is disabled; no plaintext fallback.
      deps.log({
        requestId: ctx.requestId,
        route: ctx.route,
        userId: ctx.userId,
        event: e instanceof SecretError ? `secret_${e.code}` : 'secret_error',
      });
      return INTERNAL;
    }
    const ins = await deps.db
      .from('noesis_datasources')
      .insert({
        id,
        workspace_id: req.workspaceId,
        name: req.name,
        type: req.config.type,
        status: 'pending',
        config: req.config,
        secret_ciphertext: ciphertext,
        secret_key_version: keyVersion,
        config_version: 1,
        write_access_accepted: acceptWriteAccess,
      })
      .select(DATASOURCE_COLUMNS)
      .single();
    if (ins.error || !ins.data) {
      deps.log({ requestId: ctx.requestId, route: ctx.route, userId: ctx.userId, event: 'insert_failed' });
      return INTERNAL;
    }
    await audit(deps, ctx, req.workspaceId, 'datasource.create', id, {
      type: req.config.type,
      writeAccessAccepted: acceptWriteAccess,
    });
    return ok({ datasource: rowToSummary(ins.data) }, 201);
  };
  // Non-demo creates may run under a host-supplied lock (plan limits in the Lineage app).
  return deps.withCreateLock ? deps.withCreateLock(req.workspaceId, insertRow) : insertRow();
}

async function findDemo(deps: DatasourceCoreDeps, workspaceId: string): Promise<DatasourceRow | null | 'error'> {
  const { data, error } = await deps.db
    .from('noesis_datasources')
    .select(DATASOURCE_COLUMNS)
    .eq('workspace_id', workspaceId)
    .eq('type', 'demo')
    .maybeSingle();
  if (error) return 'error';
  return data ?? null;
}

export async function getDatasource(deps: DatasourceCoreDeps, ctx: Ctx, id: string) {
  const loaded = await loadForEditor(deps, ctx, id);
  if ('fail' in loaded) return loaded.fail;
  return ok({ datasource: rowToSummary(loaded.row) });
}

export async function updateDatasource(deps: DatasourceCoreDeps, ctx: Ctx, id: string, req: UpdateDatasourceRequest) {
  const loaded = await loadForEditor(deps, ctx, id);
  if ('fail' in loaded) return loaded.fail;
  const row = loaded.row;

  // The datasource type is immutable (also enforced by a database trigger).
  if (req.config && req.config.type !== row.type) {
    return fail('validation_failed', [{ path: 'config.type', message: 'The datasource type cannot be changed.' }]);
  }
  if (row.type === 'demo' && (req.config || req.secret)) {
    return fail('validation_failed', [{ path: 'config', message: 'The demo datasource cannot be reconfigured.' }]);
  }
  if (req.config) {
    const bad = await checkConfig(deps, req.config);
    if (bad) return bad;
  }
  if (req.acceptWriteAccess === true) {
    if (!canAcceptWriteAccess(row.type)) {
      return fail('validation_failed', [
        { path: 'acceptWriteAccess', message: 'This datasource type must use a read-only login.' },
      ]);
    }
    const admin = await deps.requireRole(deps.db, ctx.userId, row.workspace_id, 'admin');
    if (!admin.ok) return admin.result;
  }
  const ackChanged = req.acceptWriteAccess !== undefined && req.acceptWriteAccess !== row.write_access_accepted;

  const patch: TablesUpdate<'noesis_datasources'> = {};
  if (req.name !== undefined) patch.name = req.name;
  // A changed acknowledgement forces a re-test, like a changed config or secret.
  const bump = req.config !== undefined || req.secret !== undefined || ackChanged;
  if (req.config) patch.config = req.config as unknown as NonNullable<Json>;
  if (req.secret) {
    try {
      const keyring = deps.keyring();
      patch.secret_ciphertext = encryptSecret(
        req.secret.password,
        { datasourceId: row.id, workspaceId: row.workspace_id },
        keyring,
      );
      patch.secret_key_version = keyring.current.version;
    } catch {
      deps.log({ requestId: ctx.requestId, route: ctx.route, userId: ctx.userId, event: 'secret_error' });
      return INTERNAL;
    }
  }
  if (bump) {
    patch.config_version = row.config_version + 1;
    patch.status = 'pending';
    patch.last_error = null;
    patch.last_tested_at = null;
    // New credentials or target: the previous acknowledgement does not carry over unless re-sent.
    patch.write_access_accepted = req.acceptWriteAccess === true;
  }
  if (Object.keys(patch).length === 0) return ok({ datasource: rowToSummary(row) });

  const upd = await deps.db
    .from('noesis_datasources')
    .update(patch)
    .eq('id', row.id)
    .eq('workspace_id', row.workspace_id)
    .eq('config_version', row.config_version)
    .select(DATASOURCE_COLUMNS)
    .maybeSingle();
  if (upd.error) return INTERNAL;
  if (!upd.data) return codeResult('version_conflict');

  if (bump) await deps.db.from('noesis_query_cache').delete().eq('datasource_id', row.id);
  await audit(deps, ctx, row.workspace_id, 'datasource.update', row.id, {
    configChanged: req.config !== undefined,
    secretChanged: req.secret !== undefined,
    writeAccessAccepted: upd.data.write_access_accepted,
  });
  return ok({ datasource: rowToSummary(upd.data) });
}

export async function deleteDatasource(deps: DatasourceCoreDeps, ctx: Ctx, id: string) {
  const loaded = await loadForEditor(deps, ctx, id);
  if ('fail' in loaded) return loaded.fail;
  const row = loaded.row;
  const used = await deps.db.from('noesis_datasets').select('id').eq('datasource_id', row.id).limit(1);
  if (used.error) return INTERNAL;
  if (Array.isArray(used.data) && used.data.length > 0) return codeResult('in_use');
  const del = await deps.db.from('noesis_datasources').delete().eq('id', row.id).eq('workspace_id', row.workspace_id);
  if (del.error) return del.error.code === '23503' ? codeResult('in_use') : INTERNAL;
  await audit(deps, ctx, row.workspace_id, 'datasource.delete', row.id, {});
  return ok(null, 204);
}

async function persistTest(
  deps: DatasourceCoreDeps,
  row: DatasourceRow,
  status: 'active' | 'error',
  lastError: string | null,
): Promise<void> {
  await deps.db
    .from('noesis_datasources')
    .update({ status, last_error: lastError, last_tested_at: deps.now().toISOString() })
    .eq('id', row.id)
    .eq('workspace_id', row.workspace_id)
    .eq('config_version', row.config_version);
}

export async function testDatasource(deps: DatasourceCoreDeps, ctx: Ctx, id: string) {
  const loaded = await loadForEditor(deps, ctx, id);
  if ('fail' in loaded) return loaded.fail;
  const row = loaded.row;
  const limited = await deps.enforceRateLimit(DATASOURCE_TEST_LIMIT, ctx.userId, row.workspace_id);
  if (limited) return limited;
  const started = Date.now();

  const failTest = async (code: ApiErrorCode) => {
    await persistTest(deps, row, 'error', code);
    await audit(deps, ctx, row.workspace_id, 'datasource.test', row.id, { ok: false, code });
    return codeResult(code);
  };

  const loadedDs = rowToLoaded(row);
  if (!loadedDs) return INTERNAL;
  let session: TestSession;
  try {
    session = await deps.openTestSession(loadedDs);
  } catch (e) {
    return failTest(errorToCode(e));
  }
  try {
    const serverVersion = await session.serverVersion();
    const findings = await checkReadOnly(session);
    const readOnlyOk = findings.length === 0;
    // A write-capable login is usable only with an admin acknowledgement, and only for dialects
    // whose connectors run every query in a transaction that cannot persist writes.
    const writeAccessAccepted = !readOnlyOk && row.write_access_accepted && canAcceptWriteAccess(row.type);
    const usable = readOnlyOk || writeAccessAccepted;
    // A (re)configured datasource may point at another database: published embeddable datasets
    // must still match their declared tenant column type, else it stays inactive (fail closed).
    const tenantTypeBad = usable && (await deps.datasourceHasTenantTypeProblem(deps.db, loadedDs));
    const passed = usable && !tenantTypeBad;
    const lastError = !usable ? 'datasource_not_read_only' : tenantTypeBad ? 'dataset_tenant_type_mismatch' : null;
    await persistTest(deps, row, passed ? 'active' : 'error', lastError);
    await audit(deps, ctx, row.workspace_id, 'datasource.test', row.id, {
      ok: passed,
      code: lastError,
      writeAccessAccepted,
      findings: findings.map((f) => f.code).join(',') || null,
    });
    return ok(
      TestDatasourceResponse.parse({
        ok: passed,
        latencyMs: Date.now() - started,
        serverVersion,
        readOnly: { ok: readOnlyOk, findings },
        writeAccessAccepted,
      }),
    );
  } catch (e) {
    return failTest(errorToCode(e));
  } finally {
    await session.close().catch(() => undefined);
  }
}

export async function getSchema(deps: DatasourceCoreDeps, ctx: Ctx, id: string, schema?: string) {
  const loaded = await loadForEditor(deps, ctx, id);
  if ('fail' in loaded) return loaded.fail;
  const row = loaded.row;
  const limited = await deps.enforceRateLimit(DATASOURCE_SCHEMA_LIMIT, ctx.userId, row.workspace_id);
  if (limited) return limited;
  if (row.status !== 'active') return codeResult('datasource_inactive');

  const ds = rowToLoaded(row);
  if (!ds) return INTERNAL;
  const effectiveSchema =
    row.type === 'demo'
      ? undefined
      : (schema ??
        (ds.config.type === 'bigquery'
          ? ds.config.dataset
          : ds.config.type === 'snowflake'
            ? ds.config.schema
            : undefined));
  const cacheKey = `schema:${row.id}:${row.config_version}${effectiveSchema ? `:${effectiveSchema}` : ''}`;
  const cached = await deps.db
    .from('noesis_query_cache')
    .select('result, expires_at')
    .eq('cache_key', cacheKey)
    .eq('workspace_id', row.workspace_id)
    .maybeSingle();
  const hit = cached.data as { result?: unknown; expires_at?: string } | null;
  if (hit?.expires_at && new Date(hit.expires_at).getTime() > deps.now().getTime()) {
    const parsed = SchemaResponse.safeParse(hit.result);
    if (parsed.success) return ok(parsed.data);
  }

  let response: SchemaResponse;
  try {
    const connector = await deps.getConnector(ds);
    response = await introspectSchema(connector, {
      type: row.type,
      ...(ds.config.type === 'mysql' || ds.config.type === 'clickhouse' ? { database: ds.config.database } : {}),
      ...(effectiveSchema ? { schema: effectiveSchema } : {}),
    });
  } catch (e) {
    return codeResult(errorToCode(e));
  }

  try {
    const bytes = Buffer.byteLength(JSON.stringify(response));
    await deps.db.from('noesis_query_cache').delete().eq('cache_key', cacheKey);
    await deps.db.from('noesis_query_cache').insert({
      cache_key: cacheKey,
      workspace_id: row.workspace_id,
      datasource_id: row.id,
      dataset_id: null,
      result: response,
      row_count: response.tables.length,
      byte_size: bytes,
      expires_at: new Date(deps.now().getTime() + SCHEMA_CACHE_TTL_MS).toISOString(),
    });
  } catch {
    deps.log({ requestId: ctx.requestId, route: ctx.route, userId: ctx.userId, event: 'schema_cache_failed' });
  }
  return ok(response);
}
