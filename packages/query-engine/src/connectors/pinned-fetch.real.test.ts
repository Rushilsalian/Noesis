import http, { type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type https from 'node:https';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPinnedFetch, type HttpsRequestFn } from './pinned-fetch';

// Goes through Node's real socket stack (lookup, autoSelectFamily, sockets) against a local server. The unit tests
// replace https.request entirely, which hid that a single-address lookup answer fails every connection on Node 20+.
// Plain http stands in for https (no test certificate); the options the pinned fetch builds are passed through as-is.
const HOST = 'org.snowflakecomputing.example';

let server: Server;
let port = 0;
const hostsSeen: string[] = [];

beforeAll(async () => {
  server = http.createServer((req, res) => {
    hostsSeen.push(req.headers.host ?? '');
    if (req.url?.startsWith('/gz')) {
      res.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip' });
      res.end(gzipSync(JSON.stringify({ data: [['a', 1]] })));
      return;
    }
    if (req.url?.startsWith('/bomb')) {
      res.writeHead(200, { 'content-encoding': 'gzip' });
      res.end(gzipSync(Buffer.alloc(40 * 1024 * 1024)));
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

/** Real http.request with the pinned fetch's own options (lookup included); only scheme and port are swapped. */
const realRequest: HttpsRequestFn = (options: https.RequestOptions, cb) => {
  // servername is TLS-only and is dropped by plain http; everything else (lookup included) is passed through.
  const plain: http.RequestOptions = { ...options, protocol: 'http:', port };
  delete (plain as { servername?: string }).servername;
  return http.request(plain, cb);
};

describe('pinned fetch over real sockets', () => {
  it('connects to the pinned address through the real lookup path', async () => {
    const f = createPinnedFetch(HOST, { address: '127.0.0.1', family: 4 }, realRequest);
    const res = await f(`https://${HOST}/api/v2/statements`, { method: 'POST', body: '{}' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(hostsSeen.at(-1)).toContain(HOST);
  });

  it('decompresses gzip partitions', async () => {
    const f = createPinnedFetch(HOST, { address: '127.0.0.1', family: 4 }, realRequest);
    const res = await f(`https://${HOST}/gz?partition=1`);
    expect(await res.json()).toEqual({ data: [['a', 1]] });
  });

  it('caps decompressed output', async () => {
    const f = createPinnedFetch(HOST, { address: '127.0.0.1', family: 4 }, realRequest);
    await expect(f(`https://${HOST}/bomb`)).rejects.toMatchObject({ code: 'query_failed' });
  });
});
