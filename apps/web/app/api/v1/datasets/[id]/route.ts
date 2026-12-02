import { UpdateDatasetRequest } from '@noesis/shared';
import { deleteDataset, getDataset, updateDataset } from '../../../../../lib/server/embed/datasets';
import { fail } from '../../../../../lib/server/embed/result';
import { handle, uuidOrNull } from '../../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

type Ctx = { params: Promise<{ id: string }> };
const badId = () => fail('validation_failed', [{ path: 'id', message: 'Invalid id' }]);

export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  return handle(request, 'GET /api/v1/datasets/:id', { mutating: false }, async ({ userId }) => {
    const id = uuidOrNull((await ctx.params).id);
    return id ? getDataset(userId, id) : badId();
  });
}

export async function PATCH(request: Request, ctx: Ctx): Promise<Response> {
  return handle(
    request,
    'PATCH /api/v1/datasets/:id',
    { mutating: true, schema: UpdateDatasetRequest },
    async ({ userId, body }) => {
      const id = uuidOrNull((await ctx.params).id);
      return id ? updateDataset(userId, id, body) : badId();
    },
  );
}

export async function DELETE(request: Request, ctx: Ctx): Promise<Response> {
  return handle(request, 'DELETE /api/v1/datasets/:id', { mutating: true }, async ({ userId }) => {
    const id = uuidOrNull((await ctx.params).id);
    return id ? deleteDataset(userId, id) : badId();
  });
}
