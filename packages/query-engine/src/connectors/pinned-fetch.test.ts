import { EventEmitter } from 'node:events';
import type https from 'node:https';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import { createPinnedFetch, type HttpsRequestFn } from './pinned-fetch';

function fake(status: number, body: string) {
  const seen: https.RequestOptions[] = [];
  const impl: HttpsRequestFn = (options, cb) => {
    seen.push(options);
    const req = new EventEmitter() as unknown as ClientRequest;
    (req as unknown as { destroy: () => void }).destroy = () => undefined;
    (req as unknown as { setTimeout: () => void }).setTimeout = () => undefined;
    (req as unknown as { end: () => void }).end = () => {
      const res = new EventEmitter() as unknown as IncomingMessage;
      (res as unknown as { statusCode: number }).statusCode = status;
      (res as unknown as { headers: Record<string, string> }).headers = {
        'content-type': 'application/json',
      };
      cb(res);
      res.emit('data', Buffer.from(body));
      res.emit('end');
    };
    return req;
  };
  return { impl, seen };
}

describe('pinned fetch', () => {
  it('connects to the pinned address while keeping the host for TLS, and does not follow redirects', async () => {
    const { impl, seen } = fake(302, '');
    const f = createPinnedFetch(
      'org.snowflakecomputing.com',
      { address: '203.0.113.7', family: 4 },
      impl,
    );
    const res = await f('https://org.snowflakecomputing.com/api/v2/statements?x=1', {
      method: 'POST',
      body: '{}',
    });
    expect(res.status).toBe(302);
    const o = seen[0]!;
    expect(o.hostname).toBe('org.snowflakecomputing.com');
    expect(o.servername).toBe('org.snowflakecomputing.com');
    expect(o.path).toBe('/api/v2/statements?x=1');
    const lookup = o.lookup as unknown as (
      h: string,
      o: object,
      cb: (e: null, a: string, f: number) => void,
    ) => void;
    let got: [string, number] | undefined;
    lookup('whatever', {}, (_e, a, fam) => {
      got = [a, fam];
    });
    expect(got).toEqual(['203.0.113.7', 4]);
  });

  it('returns the body of a normal response', async () => {
    const { impl } = fake(200, '{"data":[]}');
    const f = createPinnedFetch('h.example.com', { address: '203.0.113.7', family: 4 }, impl);
    expect(await (await f('https://h.example.com/a')).json()).toEqual({ data: [] });
  });

  it('refuses any other host, scheme or port', async () => {
    const { impl, seen } = fake(200, '{}');
    const f = createPinnedFetch('h.example.com', { address: '203.0.113.7', family: 4 }, impl);
    for (const u of [
      'https://evil.example.com/a',
      'http://h.example.com/a',
      'https://h.example.com:8443/a',
    ]) {
      await expect(f(u)).rejects.toMatchObject({ code: 'query_failed' });
    }
    expect(seen).toHaveLength(0);
  });
});
