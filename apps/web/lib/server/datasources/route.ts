import { Uuid } from '@noesis/shared';
import { badParam, guarded } from '../lineage/route-helpers';
import { resolveCaller } from '../lineage/auth';
import { respond, type Result } from '../lineage/result';
import { newRequestId } from '../http';
import { createDatasourceDeps } from './deps';
import type { Ctx, DatasourceDeps } from './service';

export { readJson } from '../lineage/route-helpers';

interface RunOptions {
  route: string;
  mutating: boolean;
}

/**
 * Common pipeline: Origin guard (mutations) + session first, then the handler (which parses
 * input and performs the workspace/role check before any work). Any throw becomes a 500.
 */
export async function runRoute(
  request: Request,
  opts: RunOptions,
  handler: (c: { deps: DatasourceDeps; ctx: Ctx; requestId: string }) => Promise<Result<unknown> | Response>,
): Promise<Response> {
  const requestId = newRequestId();
  return guarded(opts.route, requestId, async () => {
    const caller = await resolveCaller(request, { allowCli: false, mutating: opts.mutating }, requestId);
    if (caller instanceof Response) return caller;
    const out = await handler({
      deps: createDatasourceDeps(),
      ctx: { userId: caller.userId, requestId, route: opts.route },
      requestId,
    });
    return out instanceof Response ? out : respond(out, requestId);
  });
}

export function parseId(raw: string, requestId: string): { ok: true; id: string } | { ok: false; response: Response } {
  const p = Uuid.safeParse(raw);
  return p.success ? { ok: true, id: p.data } : { ok: false, response: badParam(requestId, 'datasource id') };
}
