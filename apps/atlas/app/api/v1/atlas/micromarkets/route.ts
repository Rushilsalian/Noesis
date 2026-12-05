import { handleAtlasRoute } from '../../../../../lib/server/pipeline';
import { SOURCES_SHAPES } from '../../../../../lib/server/mappers';
import { loadShapes } from '../../../../../lib/server/loaders';
import { parseWorkspaceQuery } from '../../../../../lib/server/query';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  return handleAtlasRoute(request, {
    route: 'atlas.micromarkets',
    sources: SOURCES_SHAPES,
    cacheControl: 'private, no-cache',
    parsed: parseWorkspaceQuery(request.url),
    workspaceId: (q) => q.workspaceId,
    load: (db, q) => loadShapes(db, q.city),
  });
}
