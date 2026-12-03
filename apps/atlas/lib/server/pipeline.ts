import { createServerSupabase } from '@noesis/db/server';
import { createServiceSupabase } from '@noesis/db/service';
import { ATLAS_ERRORS } from '@noesis/shared';
import { AtlasDbError, rpcAccess, selectSources, type AtlasDb, type AtlasAccess } from './atlas-rpc';
import { etagMatches, jsonError, jsonOk, logEvent, newRequestId, notModified } from './http';
import { toMeta } from './mappers';
import { atlasRateLimit, postgresStore } from './rate-limit';
import type { Details, Parsed } from './query';

/** The service-role client (generated `Database` types). Server-only. */
function getAtlasDb(): AtlasDb {
  return createServiceSupabase();
}

export type SessionUser = { ok: true; userId: string } | { ok: false };

async function sessionUser(): Promise<SessionUser> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return { ok: false };
    return { ok: true, userId: data.user.id };
  } catch {
    return { ok: false };
  }
}

export type AccessVerdict = { kind: 'ok' } | { kind: 'not_member' } | { kind: 'no_plan' } | { kind: 'error'; pgCode: string };

/** Membership and plan in one SQL function; `not_member` and `no_plan` stay distinguishable. */
export async function checkAtlasAccess(db: AtlasDb, workspaceId: string, userId: string): Promise<AccessVerdict> {
  try {
    const a: AtlasAccess = await rpcAccess(db, workspaceId, userId);
    return { kind: a };
  } catch (e) {
    return { kind: 'error', pgCode: e instanceof AtlasDbError ? e.pgCode : 'unknown' };
  }
}

export interface Loaded<T> {
  data: T;
  /** Strong validator (without quotes); enables `ETag` and `If-None-Match` handling. */
  etag?: string;
}

export interface AtlasRouteSpec<Q, T> {
  /** Route label for logs. */
  route: string;
  /** Source slugs (in display order) whose attribution goes into `meta.sources`. */
  sources: readonly string[];
  cacheControl: string;
  parsed: Parsed<Q>;
  workspaceId(q: Q): string;
  load(db: AtlasDb, q: Q): Promise<Loaded<T>>;
}

/**
 * The shared request sequence (spec §5): parsed query (400) -> session (401) -> access (404/403)
 * -> per-user rate limit (429, fails closed) -> data load -> JSON with caching headers.
 */
export async function handleAtlasRoute<Q, T extends object>(
  request: Request,
  spec: AtlasRouteSpec<Q, T>,
): Promise<Response> {
  const requestId = newRequestId();
  const { route } = spec;
  if (!spec.parsed.ok) {
    const caller = await sessionUser();
    return jsonError(
      400,
      'validation_failed',
      'The request is not valid.',
      requestId,
      caller.ok ? { details: spec.parsed.details as Details } : {},
    );
  }
  const q = spec.parsed.value;

  const user = await sessionUser();
  if (!user.ok) return jsonError(401, 'unauthenticated', 'Sign in to continue.', requestId);

  let db: AtlasDb;
  try {
    db = getAtlasDb();
  } catch {
    logEvent({ requestId, route, userId: user.userId, event: 'service_client_unavailable' });
    return jsonError(500, 'internal', 'Something went wrong.', requestId);
  }

  const verdict = await atlasRateLimit(postgresStore(db), user.userId);
  if (verdict.state !== 'ok') {
    logEvent({ requestId, route, userId: user.userId, event: verdict.state === 'limited' ? 'rate_limited' : 'rate_limit_unavailable' });
    return jsonError(429, 'rate_limited', 'Too many requests.', requestId, { retryAfterS: verdict.retryAfterS });
  }

  const access = await checkAtlasAccess(db, spec.workspaceId(q), user.userId);
  if (access.kind === 'error') {
    logEvent({ requestId, route, userId: user.userId, pgCode: access.pgCode, event: 'access_check_failed' });
    return jsonError(500, 'internal', 'Something went wrong.', requestId);
  }
  // Non-members get 404 so plan state is not disclosed.
  if (access.kind === 'not_member') return jsonError(404, 'not_found', 'Not found.', requestId);
  if (access.kind === 'no_plan') {
    return jsonError(ATLAS_ERRORS.atlas_plan_required.status, 'atlas_plan_required', ATLAS_ERRORS.atlas_plan_required.message, requestId);
  }

  try {
    const loaded = await spec.load(db, q);
    if (loaded.etag !== undefined) {
      const etag = `"${loaded.etag}"`;
      if (etagMatches(request.headers.get('if-none-match'), etag)) {
        return notModified(requestId, spec.cacheControl, etag);
      }
      const meta = toMeta(await selectSources(db, [...spec.sources]), spec.sources);
      return jsonOk({ ...loaded.data, meta }, requestId, spec.cacheControl, { ETag: etag });
    }
    const meta = toMeta(await selectSources(db, [...spec.sources]), spec.sources);
    return jsonOk({ ...loaded.data, meta }, requestId, spec.cacheControl);
  } catch (e) {
    const pgCode = e instanceof AtlasDbError ? e.pgCode : 'unknown';
    logEvent({ requestId, route, userId: user.userId, pgCode, event: 'load_failed' });
    // 22023 (invalid_parameter_value): the SQL function rejected arguments the schema let through.
    if (pgCode === '22023') return jsonError(400, 'validation_failed', 'The request is not valid.', requestId);
    return jsonError(500, 'internal', 'Something went wrong.', requestId);
  }
}
