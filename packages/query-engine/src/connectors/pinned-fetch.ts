import https from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import type { LookupAddress } from 'node:dns';
import { gunzipSync, inflateSync } from 'node:zlib';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { DatasourceError } from './errors';

/** Responses on the hosted-scan path are small JSON pages; anything bigger is a hostile or broken server. */
const MAX_RESPONSE_BYTES = 32 * 1024 * 1024;
/** A socket with no activity for this long is dropped, so a hung server cannot outlive the caller's deadline. */
const IDLE_TIMEOUT_MS = 20_000;

export type HttpsRequestFn = (
  options: https.RequestOptions,
  cb: (res: IncomingMessage) => void,
) => ClientRequest;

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
    const url = new URL(
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
    );
    if (
      url.protocol !== 'https:' ||
      url.hostname.toLowerCase() !== host.toLowerCase() ||
      url.port !== ''
    ) {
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
          // SNI must be a hostname: Node rejects (and deprecates) an IP literal here.
          servername: isIP(host) ? undefined : host,
          // Covers the connect phase explicitly (not just the global agent's default) and, with agent: false, never
          // reuses a pooled socket that was opened to an earlier pinned address for the same host.
          timeout: IDLE_TIMEOUT_MS,
          agent: false,
          // Node 20+ connects with autoSelectFamily and asks for `{ all: true }`, which expects an array; answering
          // with a single address then fails every connection (ERR_INVALID_IP_ADDRESS). Answer both shapes.
          lookup: pinnedLookup(pin),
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
            let payload: Buffer = Buffer.concat(chunks);
            // global fetch decompressed for us; Snowflake sends later result partitions gzip-encoded. The output
            // cap keeps a decompression bomb from exceeding the same limit as a plain body.
            const encoding = (out['content-encoding'] ?? '').toLowerCase();
            try {
              if (encoding === 'gzip')
                payload = gunzipSync(payload, { maxOutputLength: MAX_RESPONSE_BYTES });
              else if (encoding === 'deflate')
                payload = inflateSync(payload, { maxOutputLength: MAX_RESPONSE_BYTES });
            } catch {
              reject(new DatasourceError('query_failed'));
              return;
            }
            if (encoding === 'gzip' || encoding === 'deflate') {
              delete out['content-encoding'];
              delete out['content-length'];
            }
            resolve(new Response(noBody ? null : new Uint8Array(payload), { status, headers: out }));
          });
          res.on('error', () => reject(new DatasourceError('datasource_unreachable')));
        },
      );
      const onAbort = () => {
        req.destroy();
        reject(new DatasourceError('query_timeout'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      req.setTimeout(IDLE_TIMEOUT_MS, () => {
        req.destroy();
        reject(new DatasourceError('query_timeout'));
      });
      req.on('error', () => reject(new DatasourceError('datasource_unreachable')));
      req.on('close', () => signal?.removeEventListener('abort', onAbort));
      req.end(body);
    });
  }) as typeof fetch;
}

/**
 * Node 20+ connects with autoSelectFamily and calls lookup with `{ all: true }`, expecting an array; answering with
 * a single address then fails every connection (ERR_INVALID_IP_ADDRESS). Answer both shapes with the pinned address.
 */
export function pinnedLookup(pin: { address: string; family: 4 | 6 }): LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all) {
      const all: LookupAddress[] = [{ address: pin.address, family: pin.family }];
      (callback as unknown as (err: null, addresses: LookupAddress[]) => void)(null, all);
      return;
    }
    callback(null, pin.address, pin.family);
  };
}
