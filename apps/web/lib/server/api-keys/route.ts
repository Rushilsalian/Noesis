import type { ZodType } from 'zod';
import { getDb } from '../db';
import { logEvent } from '../http';
import type { EResult } from '../embed/result';
import { handle } from '../embed/route-helpers';
import { generateApiKey } from './keys';
import type { ApiKeyDeps, Ctx } from './service';

export function createApiKeyDeps(): ApiKeyDeps {
  return { db: getDb(), generateKey: () => generateApiKey(), log: logEvent };
}

/** Shared pipeline: Origin guard (mutations), session, JSON/Zod body, then the service function. */
export async function runApiKeyRoute<B = undefined>(
  request: Request,
  opts: { route: string; mutating: boolean; schema?: ZodType<B> },
  fn: (c: { deps: ApiKeyDeps; ctx: Ctx; body: B }) => Promise<EResult<unknown>>,
): Promise<Response> {
  return handle(
    request,
    opts.route,
    { mutating: opts.mutating, ...(opts.schema ? { schema: opts.schema } : {}) },
    async ({ userId, requestId, body }) =>
      fn({ deps: createApiKeyDeps(), ctx: { userId, requestId, route: opts.route }, body }),
  );
}
