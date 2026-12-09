import { API_KEY_REGEX, MintTokenRequest, MintTokenResponse } from '@noesis/shared';
import { z } from 'zod';

/** Short default for agent-minted tokens: they are for testing, not production pages. */
export const MCP_DEFAULT_TTL_S = 300;
export const DEFAULT_API_URL = 'https://app.usenoesis.dev';
const TIMEOUT_MS = 10_000;

export interface MintDeps {
  env: Record<string, string | undefined>;
  fetch: typeof fetch;
}

export class ToolError extends Error {}

const ApiErrorBody = z.object({ error: z.object({ code: z.string(), message: z.string(), requestId: z.string().optional() }) });

/**
 * `NOESIS_BASE_URL` (same name as the generated snippets and the skill script; `NOESIS_API_URL` is
 * accepted as a fallback) must be https, or http only for localhost. Returns the origin only.
 */
export function apiBaseUrl(env: Record<string, string | undefined>): string {
  const raw = env['NOESIS_BASE_URL'] ?? env['NOESIS_API_URL'] ?? DEFAULT_API_URL;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ToolError('NOESIS_BASE_URL is not a valid URL');
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    throw new ToolError('NOESIS_BASE_URL must use https (http is allowed only for localhost)');
  }
  return url.origin;
}

/**
 * Mints an embed token through the public server-to-server route. The API key is read from the
 * MCP server's environment, never from tool input, and is never included in results or errors.
 */
export async function mintEmbedToken(input: unknown, deps: MintDeps): Promise<MintTokenResponse & { note: string }> {
  const withDefault = typeof input === 'object' && input !== null && !('expiresIn' in input)
    ? { ...input, expiresIn: MCP_DEFAULT_TTL_S }
    : input;
  const parsed = MintTokenRequest.safeParse(withDefault);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`);
    throw new ToolError(`Invalid request: ${issues.slice(0, 5).join('; ')}`);
  }
  const apiKey = deps.env['NOESIS_API_KEY'];
  if (!apiKey) throw new ToolError('Set NOESIS_API_KEY (a workspace API key, nk_...) in the MCP server env.');
  if (!API_KEY_REGEX.test(apiKey)) throw new ToolError('NOESIS_API_KEY is not in the nk_... format.');

  const base = apiBaseUrl(deps.env);
  let res: Response;
  try {
    // No Origin header: the route refuses browser requests.
    res = await deps.fetch(`${base}/api/v1/embed-tokens`, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify(parsed.data),
      // Never follow a redirect with the API key attached.
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ToolError(`Could not reach ${base} (network error or timeout).`);
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = ApiErrorBody.safeParse(body);
    if (err.success) {
      const rid = err.data.error.requestId ? ` (requestId ${err.data.error.requestId})` : '';
      throw new ToolError(`${res.status} ${err.data.error.code}: ${err.data.error.message}${rid}. Use embed_explain_error for fixes.`);
    }
    throw new ToolError(`Noesis API returned HTTP ${res.status}.`);
  }
  const ok = MintTokenResponse.safeParse(body);
  if (!ok.success) throw new ToolError('Unexpected response from the Noesis API.');
  return {
    ...ok.data,
    note: 'Test token. In production, mint tokens on your server per request; never ship the API key to a browser.',
  };
}
