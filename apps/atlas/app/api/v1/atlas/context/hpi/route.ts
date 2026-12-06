import { handleAtlasRoute } from '../../../../../../lib/server/pipeline';
import { SOURCES_HPI } from '../../../../../../lib/server/mappers';
import { loadHpi } from '../../../../../../lib/server/loaders';
import { parseWorkspaceQuery } from '../../../../../../lib/server/query';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  return handleAtlasRoute(request, {
    route: 'atlas.hpi',
    sources: SOURCES_HPI,
    cacheControl: 'private, no-cache',
    parsed: parseWorkspaceQuery(request.url),
    workspaceId: (q) => q.workspaceId,
    load: (db, q) => loadHpi(db, q.city),
  });
}
