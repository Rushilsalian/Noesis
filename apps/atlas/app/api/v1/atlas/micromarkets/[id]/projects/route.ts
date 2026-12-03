import { handleAtlasRoute } from '../../../../../../../lib/server/pipeline';
import { SOURCES_DATA, mapProjects, monthStart } from '../../../../../../../lib/server/mappers';
import { rpcProjectsPage } from '../../../../../../../lib/server/atlas-rpc';
import { parseProjectsQuery } from '../../../../../../../lib/server/query';
import { ATLAS_PROJECTS_PAGE_MAX } from '@noesis/shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await context.params;
  return handleAtlasRoute(request, {
    route: 'atlas.projects',
    sources: SOURCES_DATA,
    cacheControl: 'private, max-age=300',
    parsed: parseProjectsQuery(request.url, id),
    workspaceId: (q) => q.workspaceId,
    async load(db, q) {
      const limit = q.limit ?? ATLAS_PROJECTS_PAGE_MAX;
      // One extra row tells us whether another page exists.
      const rows = await rpcProjectsPage(db, {
        micromarketId: q.micromarketId,
        statuses: q.statuses ?? null,
        from: monthStart(q.from),
        to: monthStart(q.to),
        after: q.after ?? null,
        limit: limit + 1,
      });
      return { data: mapProjects(rows, limit) };
    },
  });
}
