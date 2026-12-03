import { handleAtlasRoute } from '../../../../../lib/server/pipeline';
import { ATLAS_CITY, SOURCES_SHAPES, mapShapes } from '../../../../../lib/server/mappers';
import { rpcShapes } from '../../../../../lib/server/atlas-rpc';
import { parseWorkspaceQuery } from '../../../../../lib/server/query';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  return handleAtlasRoute(request, {
    route: 'atlas.micromarkets',
    sources: SOURCES_SHAPES,
    cacheControl: 'private, max-age=86400',
    parsed: parseWorkspaceQuery(request.url),
    workspaceId: (q) => q.workspaceId,
    async load(db) {
      const data = mapShapes(await rpcShapes(db, ATLAS_CITY));
      return { data, etag: String(data.boundaryVersion) };
    },
  });
}
