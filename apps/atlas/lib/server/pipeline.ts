import { createServerSupabase } from '@noesis/db/server';
import { createServiceSupabase } from '@noesis/db/service';
import { ATLAS_ERRORS } from '@noesis/shared';
import { AtlasDbError, rpcAccess, selectSources, type AtlasDb, type AtlasAccess } from './atlas-rpc';
import { etagMatches, jsonError, jsonOk, logEvent, newRequestId, notModified } from './http';
import { toMeta } from './mappers';
import { atlasRateLimit, postgresStore, type LimitVerdict } from './rate-limit';
import type { Details, Parsed } from './query';

/** The service-role client (generated `Database` types). Server-only. */
export function getAtlasDb(): AtlasDb {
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

export type GuardVerdict =
  | { kind: 'ok' }
  | { kind: 'limited'; unavailable: boolean; retryAfterS: number }
  | { kind: 'not_member' }
  | { kind: 'no_plan' }
  | { kind: 'error'; pgCode: string };

/**
 * The one access sequence for routes and the server-rendered page: the per-user rate-limit hit and
 * the membership/plan check run concurrently; both must pass. The hit is always consumed (a
 * non-member still counts), the limiter fails closed, and 429 wins over the access verdict.
 * Callers map `not_member` to 404 and `no_plan` to 403 (404 is never revealed as a plan state).
 */
export async function guardAtlasAccess(db: AtlasDb, userId: string, workspaceId: string): Promise<GuardVerdict> {
  const [limit, access]: [LimitVerdict, AccessVerdict] = await Promise.all([
    atlasRateLimit(postgresStore(db), userId),
    checkAtlasAccess(db, workspaceId, userId),
  ]);
  if (limit.state !== 'ok') return { kind: 'limited', unavailable: limit.state === 'unavailable', retryAfterS: limit.retryAfterS };
  return access;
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

export type AuthorizedCaller =
  | { ok: true; db: AtlasDb; userId: string }
  | { ok: false; response: Response };

/** Shared caller authentication + rate-limit + workspace membership/plan gate for Atlas v1 endpoints. */
export async function authorizeAtlasCaller(
  workspaceId: string,
  route: string,
  requestId: string,
): Promise<AuthorizedCaller> {
  const user = await sessionUser();
  if (!user.ok) return { ok: false, response: jsonError(401, 'unauthenticated', 'Sign in to continue.', requestId) };

  let db: AtlasDb;
  try {
    db = getAtlasDb();
  } catch {
    logEvent({ requestId, route, userId: user.userId, event: 'service_client_unavailable' });
    return { ok: false, response: jsonError(500, 'internal', 'Something went wrong.', requestId) };
  }

  const guard = await guardAtlasAccess(db, user.userId, workspaceId);
  if (guard.kind === 'limited') {
    logEvent({ requestId, route, userId: user.userId, event: guard.unavailable ? 'rate_limit_unavailable' : 'rate_limited' });
    return {
      ok: false,
      response: jsonError(429, 'rate_limited', 'Too many requests.', requestId, { retryAfterS: guard.retryAfterS }),
    };
  }
  if (guard.kind === 'error') {
    logEvent({ requestId, route, userId: user.userId, pgCode: guard.pgCode, event: 'access_check_failed' });
    return { ok: false, response: jsonError(500, 'internal', 'Something went wrong.', requestId) };
  }
  // Non-members get 404 so plan state is not disclosed.
  if (guard.kind === 'not_member') return { ok: false, response: jsonError(404, 'not_found', 'Not found.', requestId) };
  if (guard.kind === 'no_plan') {
    return {
      ok: false,
      response: jsonError(
        ATLAS_ERRORS.atlas_plan_required.status,
        'atlas_plan_required',
        ATLAS_ERRORS.atlas_plan_required.message,
        requestId,
      ),
    };
  }
  return { ok: true, db, userId: user.userId };
}

/**
 * The shared request sequence (spec §5): parsed query (400) -> session (401) -> [per-user rate limit (429, fails closed) || access (404/403)] -> data load -> JSON with caching headers.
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

  const auth = await authorizeAtlasCaller(spec.workspaceId(q), route, requestId);
  if (!auth.ok) return auth.response;
  const { db, userId } = auth;

  try {
    // The data load and the attribution lookup do not depend on each other.
    const [loaded, sourceRows] = await Promise.all([spec.load(db, q), selectSources(db, [...spec.sources])]);
    const meta = toMeta(sourceRows, spec.sources);
    if (loaded.etag !== undefined) {
      const etag = `"${loaded.etag}"`;
      if (etagMatches(request.headers.get('if-none-match'), etag)) {
        return notModified(requestId, spec.cacheControl, etag);
      }
      return jsonOk({ ...loaded.data, meta }, requestId, spec.cacheControl, { ETag: etag });
    }
    return jsonOk({ ...loaded.data, meta }, requestId, spec.cacheControl);
  } catch (e) {
    const pgCode = e instanceof AtlasDbError ? e.pgCode : 'unknown';
    logEvent({ requestId, route, userId, pgCode, event: 'load_failed' });
    // 22023 (invalid_parameter_value): the SQL function rejected arguments the schema let through.
    if (pgCode === '22023') return jsonError(400, 'validation_failed', 'The request is not valid.', requestId);
    return jsonError(500, 'internal', 'Something went wrong.', requestId);
  }
}
