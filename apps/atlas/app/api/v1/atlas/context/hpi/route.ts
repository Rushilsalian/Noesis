import { createHash } from 'node:crypto';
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
    cacheControl: 'private, no-cache',
    parsed: parseWorkspaceQuery(request.url),
    workspaceId: (q) => q.workspaceId,
    async load(db) {
      const rows = await selectHpi(db, HPI_CITY);
      // Validator over the served series (count, latest quarter, values): changes when any point does.
      const etag = createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0, 24);
      return { data: mapHpi(rows), etag };
    },
  });
}
