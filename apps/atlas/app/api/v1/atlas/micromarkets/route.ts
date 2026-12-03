import { createHash } from 'node:crypto';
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
    cacheControl: 'private, no-cache',
    parsed: parseWorkspaceQuery(request.url),
    workspaceId: (q) => q.workspaceId,
    async load(db) {
      const data = mapShapes(await rpcShapes(db, ATLAS_CITY));
      // Version alone is not enough: a reload under the same version must not serve stale shapes.
      const hash = createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 24);
      return { data, etag: `${String(data.boundaryVersion)}-${hash}` };
    },
  });
}
