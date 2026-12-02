import {
  CreateApiKeyRequest,
  EmbedOriginSummary,
  MAX_ACTIVE_API_KEYS,
  MAX_EMBED_ORIGINS,
  Uuid,
  type ApiErrorCode,
  type ApiKeySummary,
  type CreateApiKeyResponse,
} from '@noesis/shared';
import { z } from 'zod';
import type { Db } from '../db';
import { fail, ok, requireRole, type EResult } from '../embed/result';
import {
  API_KEY_COLUMNS,
  apiKeyPrefix,
  hashApiKey,
  rowToApiKeySummary,
  type ApiKeyRow,
} from './keys';
import { normalizeEmbedOrigin } from './origins';

export interface Ctx {
  userId: string;
  requestId: string;
  route: string;
}

export interface ApiKeyDeps {
  db: Db;
  generateKey: () => string;
  log: (e: { requestId: string; route: string; userId?: string; pgCode?: string; event: string }) => void;
}

/** The shared contract: the body is exactly `CreateApiKeyRequest`. */
export const CreateApiKeyBody = CreateApiKeyRequest;
/** Origin is normalised server-side, so the body takes any string up to 255 chars. */
export const CreateOriginBody = z.strictObject({ workspaceId: Uuid, origin: z.string().max(255) });

const ORIGIN_COLUMNS = 'id, workspace_id, origin, created_at, created_by';
const MAX_KEY_ATTEMPTS = 3;

function custom(status: number, code: ApiErrorCode, message: string, path?: string): EResult<never> {
  return { ok: false, status, code, message, ...(path ? { details: [{ path, message }] } : {}) };
}

async function audit(
  deps: ApiKeyDeps,
  ctx: Ctx,
  workspaceId: string,
  action: string,
  targetType: string,
  targetId: string,
  metadata: Record<string, string>,
): Promise<void> {
  try {
    const { error } = await deps.db.from('noesis_audit_log').insert({
      workspace_id: workspaceId,
      actor_id: ctx.userId,
      action,
      target_type: targetType,
      target_id: targetId,
      metadata,
    });
    // supabase-js returns errors, it does not throw: check explicitly (no secrets are logged).
    if (error) throw new Error('audit_insert_failed');
  } catch {
    deps.log({ requestId: ctx.requestId, route: ctx.route, userId: ctx.userId, event: 'audit_failed' });
  }
}

function dbFail(deps: ApiKeyDeps, ctx: Ctx, pgCode?: string): EResult<never> {
  deps.log({
    requestId: ctx.requestId,
    route: ctx.route,
    userId: ctx.userId,
    event: 'db_error',
    ...(pgCode ? { pgCode } : {}),
  });
  return fail('internal');
}

const isCap = (e: { message?: string }, name: string): boolean => (e.message ?? '').includes(name);

// --- API keys -------------------------------------------------------------------------------

export async function listApiKeys(
  deps: ApiKeyDeps,
  ctx: Ctx,
  workspaceId: string,
): Promise<EResult<{ keys: ApiKeySummary[] }>> {
  const access = await requireRole(deps.db, ctx.userId, workspaceId, 'admin');
  if (!access.ok) return access.result;
  const { data, error } = await deps.db
    .from('noesis_api_keys')
    .select(API_KEY_COLUMNS)
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false });
  if (error) return dbFail(deps, ctx, error.code);
  return ok({ keys: (data as unknown as ApiKeyRow[]).map(rowToApiKeySummary) });
}

export async function createApiKey(
  deps: ApiKeyDeps,
  ctx: Ctx,
  body: CreateApiKeyRequest,
): Promise<EResult<CreateApiKeyResponse>> {
  const access = await requireRole(deps.db, ctx.userId, body.workspaceId, 'admin');
  if (!access.ok) return access.result;

  for (let attempt = 0; attempt < MAX_KEY_ATTEMPTS; attempt++) {
    const plaintext = deps.generateKey();
    const { data, error } = await deps.db
      .from('noesis_api_keys')
      .insert({
        workspace_id: body.workspaceId,
        name: body.name,
        key_prefix: apiKeyPrefix(plaintext),
        key_hash: hashApiKey(plaintext),
        scopes: ['embed:mint'],
        created_by: ctx.userId,
      })
      .select(API_KEY_COLUMNS)
      .single();
    if (error) {
      if (isCap(error, 'noesis_api_keys_active_cap')) {
        return custom(409, 'workspace_limit', `A workspace can have at most ${MAX_ACTIVE_API_KEYS} active API keys.`);
      }
      // Prefix/hash collision: astronomically unlikely, retry with a fresh key.
      if (error.code === '23505') continue;
      return dbFail(deps, ctx, error.code);
    }
    const row = data as unknown as ApiKeyRow;
    await audit(deps, ctx, body.workspaceId, 'api_key.create', 'api_key', row.id, { prefix: row.key_prefix });
    return ok({ key: rowToApiKeySummary(row), plaintext }, 201);
  }
  return dbFail(deps, ctx, '23505');
}

/** Loads by id, then checks admin membership. Non-members get 404. Idempotent for revoked keys. */
export async function revokeApiKey(
  deps: ApiKeyDeps,
  ctx: Ctx,
  id: string,
): Promise<EResult<{ key: ApiKeySummary }>> {
  const { data, error } = await deps.db.from('noesis_api_keys').select(API_KEY_COLUMNS).eq('id', id).maybeSingle();
  if (error) return dbFail(deps, ctx, error.code);
  if (!data) return fail('not_found');
  const row = data as unknown as ApiKeyRow;
  const access = await requireRole(deps.db, ctx.userId, row.workspace_id, 'admin');
  if (!access.ok) return access.result;
  if (row.revoked_at !== null) return ok({ key: rowToApiKeySummary(row) });

  const revokedAt = new Date().toISOString();
  const { data: updated, error: uerr } = await deps.db
    .from('noesis_api_keys')
    .update({ revoked_at: revokedAt, revoked_by: ctx.userId })
    .eq('id', id)
    .eq('workspace_id', row.workspace_id)
    .is('revoked_at', null)
    .select(API_KEY_COLUMNS)
    .maybeSingle();
  if (uerr) return dbFail(deps, ctx, uerr.code);
  // Lost a race with another revoke: the key is revoked either way.
  if (!updated) return ok({ key: rowToApiKeySummary({ ...row, revoked_at: revokedAt }) });
  await audit(deps, ctx, row.workspace_id, 'api_key.revoke', 'api_key', id, { prefix: row.key_prefix });
  return ok({ key: rowToApiKeySummary(updated as unknown as ApiKeyRow) });
}

// --- Allowed origins ------------------------------------------------------------------------

interface OriginRow {
  id: string;
  workspace_id: string;
  origin: string;
  created_at: string;
  created_by: string | null;
}

const originSummary = (r: OriginRow): EmbedOriginSummary =>
  EmbedOriginSummary.parse({
    id: r.id,
    origin: r.origin,
    createdAt: new Date(r.created_at).toISOString(),
    createdBy: r.created_by,
  });

export async function listOrigins(
  deps: ApiKeyDeps,
  ctx: Ctx,
  workspaceId: string,
): Promise<EResult<{ origins: EmbedOriginSummary[] }>> {
  const access = await requireRole(deps.db, ctx.userId, workspaceId, 'admin');
  if (!access.ok) return access.result;
  const { data, error } = await deps.db
    .from('noesis_embed_origins')
    .select(ORIGIN_COLUMNS)
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: true });
  if (error) return dbFail(deps, ctx, error.code);
  return ok({ origins: (data as unknown as OriginRow[]).map(originSummary) });
}

export async function createOrigin(
  deps: ApiKeyDeps,
  ctx: Ctx,
  body: z.infer<typeof CreateOriginBody>,
): Promise<EResult<{ origin: EmbedOriginSummary }>> {
  const access = await requireRole(deps.db, ctx.userId, body.workspaceId, 'admin');
  if (!access.ok) return access.result;
  const origin = normalizeEmbedOrigin(body.origin);
  if (origin === null) {
    return fail('validation_failed', [
      { path: 'origin', message: 'Use an exact origin such as https://app.example.com (http only for localhost).' },
    ]);
  }
  const { data, error } = await deps.db
    .from('noesis_embed_origins')
    .insert({ workspace_id: body.workspaceId, origin, created_by: ctx.userId })
    .select(ORIGIN_COLUMNS)
    .single();
  if (error) {
    if (error.code === '23505') return custom(409, 'in_use', 'This origin is already allowed.', 'origin');
    if (isCap(error, 'noesis_embed_origins_cap')) {
      return custom(409, 'workspace_limit', `A workspace can have at most ${MAX_EMBED_ORIGINS} allowed origins.`);
    }
    return dbFail(deps, ctx, error.code);
  }
  const row = data as unknown as OriginRow;
  await audit(deps, ctx, body.workspaceId, 'embed_origin.create', 'embed_origin', row.id, { origin });
  return ok({ origin: originSummary(row) }, 201);
}

export async function deleteOrigin(deps: ApiKeyDeps, ctx: Ctx, id: string): Promise<EResult<null>> {
  const { data, error } = await deps.db.from('noesis_embed_origins').select(ORIGIN_COLUMNS).eq('id', id).maybeSingle();
  if (error) return dbFail(deps, ctx, error.code);
  if (!data) return fail('not_found');
  const row = data as unknown as OriginRow;
  const access = await requireRole(deps.db, ctx.userId, row.workspace_id, 'admin');
  if (!access.ok) return access.result;
  const { error: derr } = await deps.db
    .from('noesis_embed_origins')
    .delete()
    .eq('id', id)
    .eq('workspace_id', row.workspace_id);
  if (derr) return dbFail(deps, ctx, derr.code);
  await audit(deps, ctx, row.workspace_id, 'embed_origin.delete', 'embed_origin', id, { origin: row.origin });
  return { ok: true, status: 204, body: null };
}
