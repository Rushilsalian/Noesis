import { handleAtlasRoute } from '../../../../../../lib/server/pipeline';
import { HPI_CITY, SOURCES_HPI, mapHpi } from '../../../../../../lib/server/mappers';
import { selectHpi } from '../../../../../../lib/server/atlas-rpc';
import { parseWorkspaceQuery } from '../../../../../../lib/server/query';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  return handleAtlasRoute(request, {
    route: 'atlas.hpi',
    sources: SOURCES_HPI,
    cacheControl: 'private, max-age=86400',
    parsed: parseWorkspaceQuery(request.url),
    workspaceId: (q) => q.workspaceId,
    async load(db) {
      return { data: mapHpi(await selectHpi(db, HPI_CITY)) };
    },
  });
}
