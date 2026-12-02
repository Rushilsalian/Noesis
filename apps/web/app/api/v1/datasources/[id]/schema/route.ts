import { ColumnName } from '@noesis/shared';
import { parseId, runRoute } from '../../../../../../lib/server/datasources/route';
import { fail } from '../../../../../../lib/server/embed/result';
import { getSchema } from '../../../../../../lib/server/datasources/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 20;

export async function GET(request: Request, p: { params: Promise<{ id: string }> }): Promise<Response> {
  return runRoute(request, { route: 'GET /api/v1/datasources/:id/schema', mutating: false }, async ({ deps, ctx }) => {
    const id = parseId((await p.params).id);
    if (!id.ok) return id.result;
    const raw = new URL(request.url).searchParams.get('schema');
    let schema: string | undefined;
    if (raw !== null) {
      const parsed = ColumnName.safeParse(raw);
      if (!parsed.success) return fail('validation_failed', [{ path: 'schema', message: 'Invalid schema' }]);
      schema = parsed.data;
    }
    return getSchema(deps, ctx, id.id, schema);
  });
}
