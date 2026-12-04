import { handleAtlasRoute } from '../../../../../../lib/server/pipeline';
import { SOURCES_DATA } from '../../../../../../lib/server/mappers';
import { loadSummary } from '../../../../../../lib/server/loaders';
import { parseSummaryQuery } from '../../../../../../lib/server/query';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  return handleAtlasRoute(request, {
    route: 'atlas.summary',
    sources: SOURCES_DATA,
    cacheControl: 'private, max-age=60',
    parsed: parseSummaryQuery(request.url),
    workspaceId: (q) => q.workspaceId,
    load: (db, q) => loadSummary(db, q),
  });
}
