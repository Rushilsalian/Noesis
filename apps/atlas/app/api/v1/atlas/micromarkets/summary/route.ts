import { handleAtlasRoute } from '../../../../../../lib/server/pipeline';
import { ATLAS_CITY, SOURCES_DATA, mapSummary, monthStart } from '../../../../../../lib/server/mappers';
import { rpcSummary } from '../../../../../../lib/server/atlas-rpc';
import { parseSummaryQuery } from '../../../../../../lib/server/query';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  return handleAtlasRoute(request, {
    route: 'atlas.summary',
    sources: SOURCES_DATA,
    cacheControl: 'private, max-age=300',
    parsed: parseSummaryQuery(request.url),
    workspaceId: (q) => q.workspaceId,
    async load(db, q) {
      const rows = await rpcSummary(db, {
        city: ATLAS_CITY,
        from: monthStart(q.from),
        to: monthStart(q.to),
        statuses: q.statuses ?? null,
      });
      return { data: mapSummary(rows) };
    },
  });
}
