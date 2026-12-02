import { z, type ZodType } from 'zod';
import { newRequestId } from '../http';
import { resolveCaller } from '../lineage/auth';
import { guarded, readJson } from '../lineage/route-helpers';
import { respond, type EResult } from './result';

export const UuidParam = z.uuid();

export interface HandlerContext<B> {
  userId: string;
  requestId: string;
  body: B;
}

/**
 * Standard pipeline: Origin guard (mutations) -> session -> JSON/Zod body -> service function.
 * Membership and role are checked inside the service functions before any work.
 */
export async function handle<B = undefined>(
  request: Request,
  name: string,
  opts: { mutating: boolean; schema?: ZodType<B> },
  fn: (c: HandlerContext<B>) => Promise<EResult<unknown>>,
): Promise<Response> {
  const requestId = newRequestId();
  return guarded(name, requestId, async () => {
    const caller = await resolveCaller(request, { allowCli: false, mutating: opts.mutating }, requestId);
    if (caller instanceof Response) return caller;
    let body = undefined as B;
    if (opts.schema) {
      const parsed = await readJson(request, opts.schema, requestId);
      if (!parsed.ok) return parsed.response;
      body = parsed.data;
    }
    return respond(await fn({ userId: caller.userId, requestId, body }), requestId);
  });
}

/** Parses a UUID path param; returns null when malformed. */
export function uuidOrNull(v: string): string | null {
  const p = UuidParam.safeParse(v);
  return p.success ? p.data : null;
}

/** Parses `?workspaceId=` (required UUID). */
export function workspaceIdParam(request: Request): string | null {
  const v = new URL(request.url).searchParams.get('workspaceId');
  const p = UuidParam.safeParse(v);
  return p.success ? p.data : null;
}
