import 'server-only';
import { IngestError } from './errors';
import { isPathAllowed } from './robots';

/** Spec §2 (user agent, rate and budget). No personal data; the page states purpose and contact. */
export const USER_AGENT = 'NoesisAtlas/0.1 (+https://noesis-site.vercel.app/atlas-data)';
export const PRODUCT_TOKEN = 'NoesisAtlas';

/** Host allow-lists for open-source / open-government endpoints. */
export const OVERPASS_HOSTS: readonly string[] = ['overpass-api.de', 'overpass.private.coffee'];
export const DATA_GOV_IN_HOSTS: readonly string[] = ['data.gov.in', 'api.data.gov.in'];

export const DEFAULT_TIMEOUT_MS = 10_000;
export const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;
export const DEFAULT_MIN_INTERVAL_MS = 3_000;
export const DEFAULT_MAX_REDIRECTS = 3;

export interface FetcherOptions {
  allowedHosts: readonly string[];
  /** Hard cap on requests per fetcher (cron: 20). */
  maxRequests: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  timeoutMs?: number;
  maxBytes?: number;
  minIntervalMs?: number;
  maxRedirects?: number;
  /**
   * Absolute deadline (epoch ms, same clock as `now`). A hop is refused with
   * `request_budget_exhausted` when now + timeoutMs would pass it, so a request never outlives
   * the caller's time budget (cron: 45 s of a 60 s function).
   */
  deadline?: number;
}

export interface FetchedText {
  status: number;
  /** Final URL after allowed redirects. */
  url: string;
  contentType: string | null;
  text: string;
}

export interface PoliteFetcher {
  get(url: string): Promise<FetchedText>;
  /** Number of HTTP requests issued so far (redirect hops count). */
  readonly requests: number;
}

const defaultSleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Statuses meaning "stop, a human must look": never retried (spec §2). */
const BLOCK_STATUSES: ReadonlySet<number> = new Set([401, 403, 429]);

function checkUrl(raw: string, allowed: ReadonlySet<string>): URL {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new IngestError('bad_input');
  }
  if (u.protocol !== 'https:') throw new IngestError('insecure_url');
  if (u.username || u.password) throw new IngestError('bad_input');
  if (u.port && u.port !== '443') throw new IngestError('host_not_allowed');
  if (!allowed.has(u.hostname.toLowerCase())) throw new IngestError('host_not_allowed');
  return u;
}

async function readCapped(res: Response, maxBytes: number): Promise<string> {
  const declared = Number(res.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await res.body?.cancel();
    throw new IngestError('response_too_large');
  }
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new IngestError('response_too_large');
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    buf.set(c, off);
    off += c.byteLength;
  }
  return new TextDecoder('utf-8').decode(buf);
}

/**
 * Polite fetcher: https only, host allow-list, redirects followed manually and only to
 * allow-listed hosts, 10 s timeout, 2 MB cap, at least `minIntervalMs` between requests, no
 * cookies sent or kept, one request at a time. 401/403/429 raise `http_blocked`.
 */
export function createPoliteFetcher(opts: FetcherOptions): PoliteFetcher {
  const allowed = new Set(opts.allowedHosts.map((h) => h.toLowerCase()));
  const doFetch = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? defaultSleep;
  const now = opts.now ?? Date.now;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = opts.maxBytes ?? DEFAULT_MAX_BYTES;
  const minInterval = Math.max(opts.minIntervalMs ?? DEFAULT_MIN_INTERVAL_MS, 0);
  const maxRedirects = opts.maxRedirects ?? DEFAULT_MAX_REDIRECTS;

  let lastAt: number | null = null;
  let count = 0;
  let queue: Promise<unknown> = Promise.resolve();

  async function hop(url: URL): Promise<Response> {
    if (count >= opts.maxRequests) throw new IngestError('request_budget_exhausted');
    if (lastAt !== null) {
      const wait = lastAt + minInterval - now();
      if (wait > 0) await sleep(wait);
    }
    // After the politeness wait, so the check sees the time the request would really start.
    if (opts.deadline !== undefined && now() + timeoutMs > opts.deadline) {
      throw new IngestError('request_budget_exhausted');
    }
    count += 1;
    lastAt = now();
    try {
      return await doFetch(url.toString(), {
        method: 'GET',
        redirect: 'manual',
        credentials: 'omit',
        headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/json,text/plain;q=0.9' },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        throw new IngestError('request_timeout');
      }
      throw new IngestError('request_failed');
    }
  }

  async function run(rawUrl: string): Promise<FetchedText> {
    let url = checkUrl(rawUrl, allowed);
    for (let redirects = 0; ; redirects += 1) {
      const res = await hop(url);
      if (res.status >= 300 && res.status < 400 && res.status !== 304) {
        await res.body?.cancel();
        if (redirects >= maxRedirects) throw new IngestError('too_many_redirects');
        const loc = res.headers.get('location');
        if (!loc) throw new IngestError('http_error');
        let next: URL;
        try {
          next = new URL(loc, url);
        } catch {
          throw new IngestError('http_error');
        }
        if (next.protocol !== 'https:' || !allowed.has(next.hostname.toLowerCase())) {
          throw new IngestError('redirect_off_host');
        }
        url = checkUrl(next.toString(), allowed);
        continue;
      }
      if (BLOCK_STATUSES.has(res.status)) {
        await res.body?.cancel();
        throw new IngestError('http_blocked');
      }
      const text = await readCapped(res, maxBytes);
      return { status: res.status, url: url.toString(), contentType: res.headers.get('content-type'), text };
    }
  }

  return {
    get(url: string): Promise<FetchedText> {
      // Serialise: one connection at a time, even if callers do not await.
      const next = queue.then(() => run(url));
      queue = next.catch(() => undefined);
      return next;
    },
    get requests(): number {
      return count;
    },
  };
}

/**
 * robots.txt check, run once at the start of a run. 200 -> evaluate rules for `paths`;
 * 404/410 -> no robots file, allowed; anything else (403, 5xx, timeout, redirect off-host,
 * oversize) -> unreadable, which stops the run as blocked (spec §2, recon B1).
 */
export async function assertRobotsAllow(fetcher: PoliteFetcher, host: string, paths: readonly string[]): Promise<void> {
  let res: FetchedText;
  try {
    res = await fetcher.get(`https://${host}/robots.txt`);
  } catch {
    throw new IngestError('robots_unreadable');
  }
  if (res.status === 404 || res.status === 410) return;
  if (res.status !== 200) throw new IngestError('robots_unreadable');
  for (const p of paths) {
    if (!isPathAllowed(res.text, p, PRODUCT_TOKEN)) throw new IngestError('robots_disallowed');
  }
}
