import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { assertRobotsAllow, createPoliteFetcher, MAHARERA_HOSTS, USER_AGENT } from './http';
import { isPathAllowed } from './robots';

const HOST = 'https://www.maharera.maharashtra.gov.in';

function textResponse(body: string, init: ResponseInit = {}): Response {
  return new Response(body, { status: 200, ...init });
}

function mk(handler: (url: string, init: RequestInit) => Response | Promise<Response>, extra: Partial<Parameters<typeof createPoliteFetcher>[0]> = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return Promise.resolve(handler(String(url), init ?? {}));
  }) as unknown as typeof fetch;
  let t = 0;
  const sleeps: number[] = [];
  const f = createPoliteFetcher({
    allowedHosts: MAHARERA_HOSTS,
    maxRequests: 20,
    fetchImpl,
    now: () => t,
    sleep: (ms) => {
      sleeps.push(ms);
      t += ms;
      return Promise.resolve();
    },
    ...extra,
  });
  return { f, calls, sleeps, fetchImpl, tick: (ms: number) => (t += ms) };
}

describe('deadline', () => {
  it('refuses a hop when now + timeout would pass the deadline', async () => {
    const { f, fetchImpl } = mk(() => textResponse('ok'), { timeoutMs: 10_000, deadline: 25_000, minIntervalMs: 3_000 });
    await f.get(`${HOST}/a`); // t=0, 0 + 10s <= 25s
    await f.get(`${HOST}/b`); // t=3s, ok
    await f.get(`${HOST}/c`); // t=6s, ok
    // each further hop waits 3s; at t=18s 18+10 > 25
    await expect(
      (async () => {
        for (let i = 0; i < 10; i += 1) await f.get(`${HOST}/p${i}`);
      })(),
    ).rejects.toMatchObject({ code: 'request_budget_exhausted' });
    expect(vi.mocked(fetchImpl).mock.calls.length).toBeLessThan(10);
  });
});

describe('allow-list and scheme', () => {
  it('rejects http, other hosts, credentials and odd ports before any request', async () => {
    const { f, fetchImpl } = mk(() => textResponse('x'));
    await expect(f.get('http://www.maharera.maharashtra.gov.in/')).rejects.toMatchObject({ code: 'insecure_url' });
    await expect(f.get('https://example.com/')).rejects.toMatchObject({ code: 'host_not_allowed' });
    await expect(f.get('https://maharera.maharashtra.gov.in.evil.example/')).rejects.toMatchObject({ code: 'host_not_allowed' });
    await expect(f.get('https://www.maharera.maharashtra.gov.in:8443/')).rejects.toMatchObject({ code: 'host_not_allowed' });
    await expect(f.get('https://u:p@www.maharera.maharashtra.gov.in/')).rejects.toMatchObject({ code: 'bad_input' });
    await expect(f.get('not a url')).rejects.toMatchObject({ code: 'bad_input' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('sends the spec user agent, no cookies, manual redirects', async () => {
    const { f, calls } = mk(() => textResponse('hello'));
    const r = await f.get(`${HOST}/page`);
    expect(r.text).toBe('hello');
    const init = calls[0]?.init;
    expect((init?.headers as Record<string, string>)['user-agent']).toBe(USER_AGENT);
    expect(USER_AGENT).toBe('NoesisAtlas/0.1 (+https://noesis-site.vercel.app/atlas-data)');
    expect(init?.redirect).toBe('manual');
    expect(init?.credentials).toBe('omit');
  });
});

describe('redirects', () => {
  it('follows apex -> www (allow-listed) and counts both hops', async () => {
    const { f, calls } = mk((url) =>
      url.startsWith('https://maharera.')
        ? new Response(null, { status: 301, headers: { location: `${HOST}/` } })
        : textResponse('home'),
    );
    const r = await f.get('https://maharera.maharashtra.gov.in/');
    expect(r.text).toBe('home');
    expect(r.url).toBe(`${HOST}/`);
    expect(calls).toHaveLength(2);
    expect(f.requests).toBe(2);
  });

  it('refuses off-host and http redirects', async () => {
    const off = mk(() => new Response(null, { status: 302, headers: { location: 'https://evil.example/x' } }));
    await expect(off.f.get(`${HOST}/`)).rejects.toMatchObject({ code: 'redirect_off_host' });
    expect(off.calls).toHaveLength(1);
    const plain = mk(() => new Response(null, { status: 302, headers: { location: 'http://www.maharera.maharashtra.gov.in/' } }));
    await expect(plain.f.get(`${HOST}/`)).rejects.toMatchObject({ code: 'redirect_off_host' });
  });

  it('caps redirect chains', async () => {
    const { f } = mk(() => new Response(null, { status: 302, headers: { location: `${HOST}/loop` } }), { minIntervalMs: 0 });
    await expect(f.get(`${HOST}/`)).rejects.toMatchObject({ code: 'too_many_redirects' });
  });
});

describe('size cap, timeout, status handling', () => {
  it('rejects by content-length and by streamed size', async () => {
    const big = mk(() => textResponse('x', { headers: { 'content-length': String(3 * 1024 * 1024) } }));
    await expect(big.f.get(`${HOST}/a`)).rejects.toMatchObject({ code: 'response_too_large' });

    const stream = mk(() => textResponse('y'.repeat(2048)), { maxBytes: 1024 });
    await expect(stream.f.get(`${HOST}/b`)).rejects.toMatchObject({ code: 'response_too_large' });

    const exact = mk(() => textResponse('z'.repeat(1024)), { maxBytes: 1024 });
    await expect(exact.f.get(`${HOST}/c`)).resolves.toMatchObject({ status: 200 });
  });

  it('maps abort/timeout and network failure to fixed codes', async () => {
    const t = mk(() => {
      throw new DOMException('t', 'TimeoutError');
    });
    await expect(t.f.get(`${HOST}/`)).rejects.toMatchObject({ code: 'request_timeout' });
    const n = mk(() => {
      throw new TypeError('secret detail');
    });
    await expect(n.f.get(`${HOST}/`)).rejects.toMatchObject({ code: 'request_failed' });
  });

  it('401/403/429 are blocking and are not retried', async () => {
    for (const status of [401, 403, 429]) {
      const m = mk(() => new Response('denied', { status }));
      await expect(m.f.get(`${HOST}/`)).rejects.toMatchObject({ code: 'http_blocked' });
      expect(m.calls).toHaveLength(1);
    }
  });
});

describe('rate and budget', () => {
  it('waits at least 3 s between requests', async () => {
    const { f, sleeps, tick } = mk(() => textResponse('ok'));
    await f.get(`${HOST}/1`);
    expect(sleeps).toEqual([]);
    tick(1000);
    await f.get(`${HOST}/2`);
    expect(sleeps).toEqual([2000]);
    tick(5000);
    await f.get(`${HOST}/3`);
    expect(sleeps).toEqual([2000]);
  });

  it('serialises concurrent callers', async () => {
    const order: string[] = [];
    const { f } = mk(async (url) => {
      order.push(`start ${url.slice(-1)}`);
      await Promise.resolve();
      order.push(`end ${url.slice(-1)}`);
      return textResponse('ok');
    });
    await Promise.all([f.get(`${HOST}/a`), f.get(`${HOST}/b`)]);
    expect(order).toEqual(['start a', 'end a', 'start b', 'end b']);
  });

  it('stops at the request budget', async () => {
    const { f } = mk(() => textResponse('ok'), { maxRequests: 2 });
    await f.get(`${HOST}/1`);
    await f.get(`${HOST}/2`);
    await expect(f.get(`${HOST}/3`)).rejects.toMatchObject({ code: 'request_budget_exhausted' });
  });
});

describe('robots.txt', () => {
  it('403 and unreadable robots.txt stop the run (recon B1)', async () => {
    const m403 = mk(() => new Response('Forbidden', { status: 403 }));
    await expect(assertRobotsAllow(m403.f, 'www.maharera.maharashtra.gov.in', ['/'])).rejects.toMatchObject({ code: 'robots_unreadable' });
    const m500 = mk(() => new Response('oops', { status: 500 }));
    await expect(assertRobotsAllow(m500.f, 'www.maharera.maharashtra.gov.in', ['/'])).rejects.toMatchObject({ code: 'robots_unreadable' });
    const mt = mk(() => {
      throw new DOMException('t', 'TimeoutError');
    });
    await expect(assertRobotsAllow(mt.f, 'www.maharera.maharashtra.gov.in', ['/'])).rejects.toMatchObject({ code: 'robots_unreadable' });
  });

  it('404 means no robots file; a disallow stops the run', async () => {
    const m404 = mk(() => new Response('nf', { status: 404 }));
    await expect(assertRobotsAllow(m404.f, 'www.maharera.maharashtra.gov.in', ['/'])).resolves.toBeUndefined();
    const dis = mk(() => textResponse('User-agent: *\nDisallow: /\n'));
    await expect(assertRobotsAllow(dis.f, 'www.maharera.maharashtra.gov.in', ['/x'])).rejects.toMatchObject({ code: 'robots_disallowed' });
  });

  it('isPathAllowed: product group beats *, longest rule wins, allow wins ties', () => {
    const txt = ['User-agent: *', 'Disallow: /private', 'Allow: /private/ok', '', 'User-agent: NoesisAtlas', 'Disallow: /blocked$', ''].join('\n');
    expect(isPathAllowed(txt, '/blocked', 'NoesisAtlas')).toBe(false);
    expect(isPathAllowed(txt, '/blocked/more', 'NoesisAtlas')).toBe(true);
    expect(isPathAllowed(txt, '/private/x', 'Other')).toBe(false);
    expect(isPathAllowed(txt, '/private/ok/y', 'Other')).toBe(true);
    expect(isPathAllowed('User-agent: *\nDisallow:\n', '/anything', 'x')).toBe(true);
    expect(isPathAllowed('User-agent: *\nDisallow: /a*b\n', '/axxb', 'x')).toBe(false);
  });
});
