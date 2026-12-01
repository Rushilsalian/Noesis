import { jsonError, jsonOk, newRequestId } from '../../../../../../../lib/server/http';
import { getSessionUserId } from '../../../../../../../lib/server/lineage/auth';
import { lookupReportBySlug } from '../../../../../../../lib/server/lineage/reports';
import { guarded } from '../../../../../../../lib/server/lineage/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, ctx: Ctx): Promise<Response> {
  const requestId = newRequestId();
  return guarded('GET /api/v1/lineage/reports/by-slug/:slug', requestId, async () => {
    const { slug } = await ctx.params;
    const viewerId = await getSessionUserId();
    const result = await lookupReportBySlug(slug, viewerId);
    if (!result.found) return jsonError(404, 'not_found', 'Report not found.', requestId);
    const res = jsonOk(result.body, 200, requestId);
    if (result.visibility !== 'public') res.headers.set('X-Robots-Tag', 'noindex');
    return res;
  });
}
