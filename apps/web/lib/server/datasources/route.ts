import { Uuid } from '@noesis/shared';
import type { ZodType } from 'zod';
import { fail, type EResult } from '../embed/result';
import { handle } from '../embed/route-helpers';
import { createDatasourceDeps } from './deps';
import type { Ctx, DatasourceDeps } from './service';

interface RunOptions<B> {
  route: string;
  mutating: boolean;
  schema?: ZodType<B>;
}

/**
 * Datasource routes share the Embed pipeline (`handle`): Origin guard (mutations), session,
 * JSON/Zod body, then the service function which performs the membership/role check first.
 */
export async function runRoute<B = undefined>(
  request: Request,
  opts: RunOptions<B>,
  handler: (c: { deps: DatasourceDeps; ctx: Ctx; body: B }) => Promise<EResult<unknown>>,
): Promise<Response> {
  return handle(
    request,
    opts.route,
    { mutating: opts.mutating, ...(opts.schema ? { schema: opts.schema } : {}) },
    async ({ userId, requestId, body }) =>
      handler({ deps: createDatasourceDeps(), ctx: { userId, requestId, route: opts.route }, body }),
  );
}

/** Parses a UUID path/query param: the id, or a typed 400 result. */
export function parseId(raw: string, path = 'id'): { ok: true; id: string } | { ok: false; result: EResult<never> } {
  const p = Uuid.safeParse(raw);
  return p.success
    ? { ok: true, id: p.data }
    : { ok: false, result: fail('validation_failed', [{ path, message: 'Invalid id' }]) };
}
