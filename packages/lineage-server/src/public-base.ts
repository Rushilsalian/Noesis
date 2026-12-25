/**
 * Public origin placed in device-flow links. It is the origin of the app that serves the request:
 * the mounting app passes its own configured URL. Old CLIs require the verification URI to start
 * with the base URL they called.
 *
 * In production the configured URL is required and must be https: falling back to the request's
 * Host header there would let a misconfigured deployment mint links from a forged host.
 * Elsewhere (local, preview) the request origin is the fallback.
 */
export function resolvePublicBase(
  configured: string | undefined,
  request: Request,
  env: string | undefined = process.env.VERCEL_ENV,
): string {
  const production = env === 'production';
  const raw = configured?.trim();
  if (raw) {
    try {
      const url = new URL(raw);
      if (url.protocol === 'https:' || (!production && url.protocol === 'http:')) return url.origin;
    } catch {
      // handled below
    }
  }
  if (production) {
    throw new Error('Public app URL is missing or invalid in production');
  }
  return new URL(request.url).origin;
}
