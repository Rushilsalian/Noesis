import type { GetConnector, LoadedDatasource } from '@noesis/query-engine';
import { DatasourceError } from '@noesis/query-engine/connectors';
import type { TestSession } from '@noesis/query-engine/connectors';
import { introspectSchema } from '@noesis/query-engine/introspect';
import { NetError, privateHostsAllowed } from '@noesis/query-engine/net';
import { checkReadOnly } from '@noesis/query-engine/readonly';
import { SecretError, encryptSecret } from '@noesis/query-engine/secrets';
import type { Keyring } from '@noesis/query-engine/secrets';
import {
  DatasourceConfig,
  EMBED_ERRORS,
  SchemaResponse,
  TestDatasourceResponse,
  type ApiErrorCode,
  type CreateDatasourceRequest,
  type UpdateDatasourceRequest,
} from '@noesis/shared';
import { failResult, okResult, type Result } from '../lineage/result';
import { DATASOURCE_SCHEMA_LIMIT, DATASOURCE_TEST_LIMIT, enforceRateLimit } from './rate-limit';
import {
  DATASOURCE_COLUMNS,
  roleAtLeast,
  rowToLoaded,
  rowToSummary,
  type Db,
  type DatasourceRow,
  type Role,
} from './store';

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

export interface Ctx {
  userId: string;
  requestId: string;
  route: string;
}

const SCHEMA_CACHE_TTL_MS = 10 * 60_000;
const FORBIDDEN = failResult(403, 'forbidden', 'You do not have access to this workspace.');
const NOT_FOUND = failResult(404, 'not_found', 'Datasource not found.');
const INTERNAL = failResult(500, 'internal', 'Something went wrong.');

function codeResult(code: ApiErrorCode): Result<never> {
  if (code in EMBED_ERRORS) {
    const e = EMBED_ERRORS[code as keyof typeof EMBED_ERRORS];
    return failResult(e.status, code, e.message);
  }
  return INTERNAL;
}

/** Maps a connector/net error to a typed failure; unknown errors become `internal`. */
function errorToCode(e: unknown): ApiErrorCode {
  if (e instanceof DatasourceError) return e.code === 'internal' ? 'internal' : e.code;
  if (e instanceof NetError) return e.code === 'blocked_host' ? 'blocked_host' : 'datasource_unreachable';
  return 'internal';
}

async function membership(deps: DatasourceDeps, workspaceId: string, userId: string): Promise<Role | null> {
  const { data, error } = await deps.db
    .from('noesis_workspace_members')
    .select('role')
    .eq('workspace_id', workspaceId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  const role = (data as { role?: unknown }).role;
  return typeof role === 'string' ? (role as Role) : null;
}

async function audit(
  deps: DatasourceDeps,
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
  deps: DatasourceDeps,
  ctx: Ctx,
  id: string,
): Promise<{ row: DatasourceRow } | { fail: Result<never> }> {
  const { data, error } = await deps.db.from('noesis_datasources').select(DATASOURCE_COLUMNS).eq('id', id).maybeSingle();
  if (error) {
    deps.log({ requestId: ctx.requestId, route: ctx.route, userId: ctx.userId, event: 'db_error' });
    return { fail: INTERNAL };
  }
  if (!data) return { fail: NOT_FOUND };
  const row = data as DatasourceRow;
  const role = await membership(deps, row.workspace_id, ctx.userId);
  if (role === null) return { fail: NOT_FOUND };
  if (!roleAtLeast(role, 'editor')) return { fail: FORBIDDEN };
  return { row };
}

/** Server-side config rules beyond Zod. Returns an error result or null. */
async function checkConfig(deps: DatasourceDeps, config: DatasourceConfig): Promise<Result<never> | null> {
  if (config.type === 'demo') return null;
  if (config.type === 'mssql' && config.trustServerCertificate && !privateHostsAllowed(deps.env)) {
    return {
      ok: false,
      status: 400,
      code: 'validation_failed',
      message: 'trustServerCertificate is only allowed for local development.',
    };
  }
  try {
    await deps.assertHostAllowed(config.host, config.user);
  } catch (e) {
    return errorToCode(e) === 'blocked_host' ? codeResult('blocked_host') : INTERNAL;
  }
  return null;
}

export async function listDatasources(deps: DatasourceDeps, ctx: Ctx, workspaceId: string) {
  const role = await membership(deps, workspaceId, ctx.userId);
  if (!roleAtLeast(role, 'editor')) return FORBIDDEN;
  const { data, error } = await deps.db
    .from('noesis_datasources')
    .select(DATASOURCE_COLUMNS)
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: true });
  if (error) return INTERNAL;
  return okResult({ datasources: ((data ?? []) as DatasourceRow[]).map(rowToSummary) });
}

export async function createDatasource(deps: DatasourceDeps, ctx: Ctx, req: CreateDatasourceRequest) {
  const role = await membership(deps, req.workspaceId, ctx.userId);
  if (!roleAtLeast(role, 'editor')) return FORBIDDEN;

  if (req.config.type === 'demo') {
    const existing = await findDemo(deps, req.workspaceId);
    if (existing === 'error') return INTERNAL;
    if (existing) return okResult({ datasource: rowToSummary(existing) }, 200);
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
      return again && again !== 'error' ? okResult({ datasource: rowToSummary(again) }, 200) : INTERNAL;
    }
    if (ins.error || !ins.data) return INTERNAL;
    await audit(deps, ctx, req.workspaceId, 'datasource.create', id, { type: 'demo' });
    return okResult({ datasource: rowToSummary(ins.data as DatasourceRow) }, 201);
  }

  const bad = await checkConfig(deps, req.config);
  if (bad) return bad;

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
    })
    .select(DATASOURCE_COLUMNS)
    .single();
  if (ins.error || !ins.data) {
    deps.log({ requestId: ctx.requestId, route: ctx.route, userId: ctx.userId, event: 'insert_failed' });
    return INTERNAL;
  }
  await audit(deps, ctx, req.workspaceId, 'datasource.create', id, { type: req.config.type });
  return okResult({ datasource: rowToSummary(ins.data as DatasourceRow) }, 201);
}

async function findDemo(deps: DatasourceDeps, workspaceId: string): Promise<DatasourceRow | null | 'error'> {
  const { data, error } = await deps.db
    .from('noesis_datasources')
    .select(DATASOURCE_COLUMNS)
    .eq('workspace_id', workspaceId)
    .eq('type', 'demo')
    .maybeSingle();
  if (error) return 'error';
  return (data as DatasourceRow | null) ?? null;
}

export async function getDatasource(deps: DatasourceDeps, ctx: Ctx, id: string) {
  const loaded = await loadForEditor(deps, ctx, id);
  if ('fail' in loaded) return loaded.fail;
  return okResult({ datasource: rowToSummary(loaded.row) });
}

export async function updateDatasource(deps: DatasourceDeps, ctx: Ctx, id: string, req: UpdateDatasourceRequest) {
  const loaded = await loadForEditor(deps, ctx, id);
  if ('fail' in loaded) return loaded.fail;
  const row = loaded.row;

  // The datasource type is immutable (also enforced by a database trigger).
  if (req.config && req.config.type !== row.type) {
    return {
      ok: false,
      status: 400,
      code: 'validation_failed',
      message: 'The datasource type cannot be changed.',
    } satisfies Result<never>;
  }
  if (row.type === 'demo' && (req.config || req.secret)) {
    return failResult(400, 'validation_failed', 'The demo datasource cannot be reconfigured.');
  }
  if (req.config) {
    const bad = await checkConfig(deps, req.config);
    if (bad) return bad;
  }

  const patch: Record<string, unknown> = {};
  if (req.name !== undefined) patch.name = req.name;
  const bump = req.config !== undefined || req.secret !== undefined;
  if (req.config) patch.config = req.config;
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
  }
  if (Object.keys(patch).length === 0) return okResult({ datasource: rowToSummary(row) });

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
  });
  return okResult({ datasource: rowToSummary(upd.data as DatasourceRow) });
}

export async function deleteDatasource(deps: DatasourceDeps, ctx: Ctx, id: string) {
  const loaded = await loadForEditor(deps, ctx, id);
  if ('fail' in loaded) return loaded.fail;
  const row = loaded.row;
  const used = await deps.db.from('noesis_datasets').select('id').eq('datasource_id', row.id).limit(1);
  if (used.error) return INTERNAL;
  if (Array.isArray(used.data) && used.data.length > 0) return codeResult('in_use');
  const del = await deps.db.from('noesis_datasources').delete().eq('id', row.id).eq('workspace_id', row.workspace_id);
  if (del.error) return del.error.code === '23503' ? codeResult('in_use') : INTERNAL;
  await audit(deps, ctx, row.workspace_id, 'datasource.delete', row.id, {});
  return okResult(null, 204);
}

async function persistTest(
  deps: DatasourceDeps,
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

export async function testDatasource(deps: DatasourceDeps, ctx: Ctx, id: string) {
  const loaded = await loadForEditor(deps, ctx, id);
  if ('fail' in loaded) return loaded.fail;
  const row = loaded.row;
  const limited = enforceRateLimit(DATASOURCE_TEST_LIMIT, ctx.userId, row.workspace_id, deps.now().getTime());
  if (limited) return limited;
  const started = Date.now();

  const fail = async (code: ApiErrorCode) => {
    await persistTest(deps, row, 'error', code);
    await audit(deps, ctx, row.workspace_id, 'datasource.test', row.id, { ok: false, code });
    return codeResult(code);
  };

  let session: TestSession;
  try {
    session = await deps.openTestSession(rowToLoaded(row));
  } catch (e) {
    return fail(errorToCode(e));
  }
  try {
    const serverVersion = await session.serverVersion();
    const findings = await checkReadOnly(session);
    const readOnlyOk = findings.length === 0;
    await persistTest(deps, row, readOnlyOk ? 'active' : 'error', readOnlyOk ? null : 'datasource_not_read_only');
    await audit(deps, ctx, row.workspace_id, 'datasource.test', row.id, {
      ok: readOnlyOk,
      code: readOnlyOk ? null : 'datasource_not_read_only',
    });
    return okResult(
      TestDatasourceResponse.parse({
        ok: readOnlyOk,
        latencyMs: Date.now() - started,
        serverVersion,
        readOnly: { ok: readOnlyOk, findings },
      }),
    );
  } catch (e) {
    return fail(errorToCode(e));
  } finally {
    await session.close().catch(() => undefined);
  }
}

export async function getSchema(deps: DatasourceDeps, ctx: Ctx, id: string, schema?: string) {
  const loaded = await loadForEditor(deps, ctx, id);
  if ('fail' in loaded) return loaded.fail;
  const row = loaded.row;
  const limited = enforceRateLimit(DATASOURCE_SCHEMA_LIMIT, ctx.userId, row.workspace_id, deps.now().getTime());
  if (limited) return limited;
  if (row.status !== 'active') return codeResult('datasource_inactive');

  const ds = rowToLoaded(row);
  const effectiveSchema = row.type === 'demo' ? undefined : schema;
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
    if (parsed.success) return okResult(parsed.data);
  }

  let response: SchemaResponse;
  try {
    const connector = await deps.getConnector(ds);
    response = await introspectSchema(connector, {
      type: row.type,
      ...(ds.config.type === 'mysql' ? { database: ds.config.database } : {}),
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
  return okResult(response);
}
