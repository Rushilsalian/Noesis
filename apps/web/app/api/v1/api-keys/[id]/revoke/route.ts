import { fail } from '../../../../../../lib/server/embed/result';
import { uuidOrNull } from '../../../../../../lib/server/embed/route-helpers';
import { runApiKeyRoute } from '../../../../../../lib/server/api-keys/route';
import { revokeApiKey } from '../../../../../../lib/server/api-keys/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function POST(request: Request, c: { params: Promise<{ id: string }> }): Promise<Response> {
  return runApiKeyRoute(
    request,
    { route: 'POST /api/v1/api-keys/:id/revoke', mutating: true },
    async ({ deps, ctx }) => {
      const id = uuidOrNull((await c.params).id);
      if (!id) return fail('validation_failed', [{ path: 'id', message: 'Invalid id' }]);
      return revokeApiKey(deps, ctx, id);
    },
  );
}
