import { handleAtlasRoute } from '../../../../../lib/server/pipeline';
import { SOURCES_DATA, mapTrends, monthStart } from '../../../../../lib/server/mappers';
import { rpcTrends } from '../../../../../lib/server/atlas-rpc';
import { parseTrendsQuery } from '../../../../../lib/server/query';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  return handleAtlasRoute(request, {
    route: 'atlas.trends',
    sources: SOURCES_DATA,
    cacheControl: 'private, max-age=300',
    parsed: parseTrendsQuery(request.url),
    workspaceId: (q) => q.workspaceId,
    async load(db, q) {
      const rows = await rpcTrends(db, {
        ids: q.micromarketIds,
        from: monthStart(q.filters.from),
        to: monthStart(q.filters.to),
        statuses: q.filters.statuses ?? null,
      });
      return { data: mapTrends(rows, q.micromarketIds) };
    },
  });
}
