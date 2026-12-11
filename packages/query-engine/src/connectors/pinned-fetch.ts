import https from 'node:https';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { DatasourceError } from './errors';

/** Responses on the hosted-scan path are small JSON pages; anything bigger is a hostile or broken server. */
const MAX_RESPONSE_BYTES = 32 * 1024 * 1024;

export type HttpsRequestFn = (options: https.RequestOptions, cb: (res: IncomingMessage) => void) => ClientRequest;

/**
 * A minimal `fetch` for one HTTPS host that always connects to `address` (the IP checked by `resolvePinnedHost`),
 * so DNS rebinding between the check and the connect is impossible, while TLS still validates against `host`
 * (SNI and certificate name). Redirects are never followed: a 3xx comes back as a plain response for the caller
 * to reject. Only requests to `https://<host>/...` are allowed. Node's bundled HTTP stack is used, so no
 * extra dependency is needed.
 */
export function createPinnedFetch(
  host: string,
  pin: { address: string; family: 4 | 6 },
  requestImpl: HttpsRequestFn = https.request as HttpsRequestFn,
): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== host.toLowerCase() || url.port !== '') {
      throw new DatasourceError('query_failed');
    }
    const signal = init?.signal ?? undefined;
    if (signal?.aborted) throw new DatasourceError('query_timeout');
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => {
      headers[k] = v;
    });
    const body = typeof init?.body === 'string' ? init.body : undefined;
    if (body !== undefined) headers['content-length'] = String(Buffer.byteLength(body));

    return new Promise<Response>((resolve, reject) => {
      const req = requestImpl(
        {
          protocol: 'https:',
          hostname: host,
          path: `${url.pathname}${url.search}`,
          method: init?.method ?? 'GET',
          headers,
          servername: host,
          lookup: (_h, _o, cb) => (cb as (e: null, a: string, f: number) => void)(null, pin.address, pin.family),
        },
        (res) => {
          const chunks: Buffer[] = [];
          let total = 0;
          res.on('data', (c: Buffer) => {
            total += c.length;
            if (total > MAX_RESPONSE_BYTES) {
              req.destroy();
              reject(new DatasourceError('query_failed'));
              return;
            }
            chunks.push(c);
          });
          res.on('end', () => {
            const status = res.statusCode ?? 0;
            const noBody = status === 204 || status === 205 || status === 304;
            const out: Record<string, string> = {};
            for (const [k, v] of Object.entries(res.headers)) {
              if (typeof v === 'string') out[k] = v;
            }
            resolve(new Response(noBody ? null : Buffer.concat(chunks), { status, headers: out }));
          });
          res.on('error', () => reject(new DatasourceError('datasource_unreachable')));
        },
      );
      const onAbort = () => {
        req.destroy();
        reject(new DatasourceError('query_timeout'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      req.on('error', () => reject(new DatasourceError('datasource_unreachable')));
      req.on('close', () => signal?.removeEventListener('abort', onAbort));
      req.end(body);
    });
  }) as typeof fetch;
}
