import { isSameOrigin } from '@noesis/db/http';
import { createServerSupabase } from '@noesis/db/server';
import { createServiceSupabase } from '@noesis/db/service';
import { jsonError } from '../http';
import { sha256Hex } from './generators';

export const CLI_SCOPE = 'lineage:share';
const BEARER_RE = /^Bearer (nlc_[A-Za-z0-9]{20,128})$/;

export interface Caller {
  userId: string;
  via: 'session' | 'cli';
  tokenId?: string;
}

export async function getSessionUserId(): Promise<string | null> {
  try {
    const session = await createServerSupabase();
    const { data, error } = await session.auth.getUser();
    if (error || !data.user) return null;
    return data.user.id;
  } catch {
    return null;
  }
}

/** SHA-256 lookup; rejects revoked, expired and wrong-scope tokens. Updates last_used_at. */
export async function authenticateCliToken(token: string): Promise<Caller | null> {
  const service = createServiceSupabase();
  const { data } = await service
    .from('noesis_cli_tokens')
    .select('id, user_id, scopes, expires_at, revoked_at')
    .eq('token_hash', sha256Hex(token))
    .maybeSingle();
  if (!data) return null;
  if (data.revoked_at !== null) return null;
  if (new Date(data.expires_at).getTime() <= Date.now()) return null;
  if (!data.scopes.includes(CLI_SCOPE)) return null;
  await service
    .from('noesis_cli_tokens')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', data.id);
  return { userId: data.user_id, via: 'cli', tokenId: data.id };
}

/**
 * Auth first. A bearer header (only where allowed) takes precedence and ignores cookies;
 * otherwise a session cookie. Session mutations get the Origin check before auth.
 */
export async function resolveCaller(
  request: Request,
  opts: { allowCli: boolean; mutating: boolean },
  requestId: string,
): Promise<Caller | Response> {
  const header = request.headers.get('authorization');
  if (header !== null) {
    const match = opts.allowCli ? BEARER_RE.exec(header) : null;
    const caller = match?.[1] ? await authenticateCliToken(match[1]) : null;
    return caller ?? jsonError(401, 'unauthenticated', 'Invalid or expired token.', requestId);
  }
  if (opts.mutating && !isSameOrigin(request)) {
    return jsonError(403, 'forbidden', 'Cross-origin request rejected.', requestId);
  }
  const userId = await getSessionUserId();
  if (!userId) return jsonError(401, 'unauthenticated', 'Sign in required.', requestId);
  return { userId, via: 'session' };
}
