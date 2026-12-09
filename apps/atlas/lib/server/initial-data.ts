import { isRlsPoolConfigured, withUserRls } from '@noesis/db/rls';
import { createServiceSupabase } from '@noesis/db/service';
import { HpiSeries, MicromarketShapes, MicromarketSummary } from '@noesis/shared';
import { selectSources, type AtlasDb } from './atlas-rpc';
import { getAtlasDb, guardAtlasAccess } from './pipeline';
import { loadHpi, loadShapes, loadSummary } from './loaders';
import { SOURCES_DATA, SOURCES_HPI, SOURCES_SHAPES, toMeta } from './mappers';
import { logEvent, newRequestId } from './http';

/** What the server hands the client app so its first load needs no browser round trip. */
export interface AtlasInitialData {
  shapes: MicromarketShapes | null;
  summary: MicromarketSummary | null;
  hpi: HpiSeries | null;
}

/**
 * `ok`: access passed; each part is null when its load failed (the client then fetches it itself).
 * `not_enabled`: not a member (404 on the API) or no Atlas plan (403): the page shows the entitlement state.
 * `unavailable`: rate limited, limiter down or access check failed: no data; the client's own
 * requests re-run the full route pipeline and surface the real status.
 */
export type InitialResult =
  | { status: 'ok'; data: AtlasInitialData }
  | { status: 'not_enabled' }
  | { status: 'unavailable' };

async function settle<T>(route: string, requestId: string, userId: string, p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch {
    logEvent({ requestId, route, userId, event: 'initial_load_failed' });
    return null;
  }
}

/**
 * Same security sequence as the route handlers (shared `guardAtlasAccess`): the caller supplies the
 * session user id (already verified by `getUser`); the workspace id is never trusted without the
 * access check. Data loads run in parallel and reuse the routes' loaders and Zod contracts.
 */
export async function loadInitialAtlas(
  userId: string,
  workspaceId: string,
  range: { from: string; to: string },
  dbOverride?: AtlasDb,
): Promise<InitialResult> {
  const requestId = newRequestId();
  let db: AtlasDb;
  try {
    db = dbOverride ?? getAtlasDb();
  } catch {
    logEvent({ requestId, route: 'atlas.page', userId, event: 'service_client_unavailable' });
    return { status: 'unavailable' };
  }

  const guard = await guardAtlasAccess(db, userId, workspaceId);
  if (guard.kind === 'not_member' || guard.kind === 'no_plan') return { status: 'not_enabled' };
  if (guard.kind !== 'ok') {
    logEvent({ requestId, route: 'atlas.page', userId, event: guard.kind === 'limited' ? 'rate_limited' : 'access_check_failed' });
    return { status: 'unavailable' };
  }

  // One attribution lookup serves all three bodies.
  const sourcesP = selectSources(db, [...new Set([...SOURCES_SHAPES, ...SOURCES_DATA, ...SOURCES_HPI])]);
  const [shapes, summary, hpi] = await Promise.all([
    settle('atlas.page.shapes', requestId, userId, Promise.all([loadShapes(db), sourcesP]).then(([l, s]) =>
      MicromarketShapes.parse({ ...l.data, meta: toMeta(s, SOURCES_SHAPES) }),
    )),
    settle('atlas.page.summary', requestId, userId, Promise.all([loadSummary(db, range), sourcesP]).then(([l, s]) =>
      MicromarketSummary.parse({ ...l.data, meta: toMeta(s, SOURCES_DATA) }),
    )),
    settle('atlas.page.hpi', requestId, userId, Promise.all([loadHpi(db), sourcesP]).then(([l, s]) =>
      HpiSeries.parse({ ...l.data, meta: toMeta(s, SOURCES_HPI) }),
    )),
  ]);
  return { status: 'ok', data: { shapes, summary, hpi } };
}

export async function listUserWorkspaces(
  userId: string,
): Promise<{ workspaces: { id: string; name: string; slug: string }[]; error: boolean }> {
  try {
    if (isRlsPoolConfigured()) {
      const workspaces = await withUserRls(userId, async (client) => {
        const r = await client.query<{ id: string; name: string; slug: string }>(
          'select id, name, slug from public.noesis_workspaces order by name asc',
        );
        return r.rows;
      });
      return { workspaces, error: false };
    }
    const db = createServiceSupabase();
    const { data: rows, error } = await db
      .from('noesis_workspace_members')
      .select('noesis_workspaces(id, name, slug)')
      .eq('user_id', userId);
    if (error) {
      return { workspaces: [], error: true };
    }
    const workspaces = (rows ?? [])
      .map((r) => r.noesis_workspaces)
      .filter((w): w is { id: string; name: string; slug: string } => Boolean(w))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { workspaces, error: false };
  } catch {
    return { workspaces: [], error: true };
  }
}
