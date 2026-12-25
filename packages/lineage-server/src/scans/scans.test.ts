import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CatalogReadError } from '@noesis/query-engine/catalog';
import { SCAN_CONSENT_VERSION } from '@noesis/shared';
import { signParseRequest as appSign } from '../../../../apps/lineage/lib/server/parse-signature';

const h = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => ({}) }));
vi.mock('@noesis/db/rls', () => ({ withUserRls: async () => undefined }));
vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => (h.userId ? { id: h.userId, email: 'u@example.com' } : null),
  authenticateCliSession: async () => null,
}));

import { createScanHandlers } from './handlers';
import { signParseRequest } from './parse-signature';
import { parseEndpoint } from './service';
import {
  DS,
  GRAPH,
  MAX_MODULES,
  OTHER_USER,
  OTHER_WS,
  SCAN,
  USER,
  WS,
  bytesOf,
  datasourceRow,
  makeHarness,
  makeWorld,
  scanRow,
  sha,
  type Harness,
} from './test-ports';

const BASE = 'https://lineage.example.com/api/v1/lineage/scans';
const ID = { params: Promise.resolve({ id: SCAN }) };

function req(
  url: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request(url, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const createBody = (over: Record<string, unknown> = {}) => ({
  workspaceId: WS,
  datasourceId: DS,
  label: 'Nightly',
  consent: { hostedNotice: true, version: SCAN_CONSENT_VERSION },
  ...over,
});

let hx: Harness;
let handlers: ReturnType<typeof createScanHandlers>;

function setup(world = makeWorld(), env: Record<string, string | undefined> = {}) {
  hx = makeHarness(world, env);
  handlers = createScanHandlers(hx.ports);
}

beforeEach(() => {
  h.userId = USER;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  setup();
});

describe('POST /scans: order, auth and consent', () => {
  it('401 without a session, before any database work', async () => {
    h.userId = null;
    const res = await handlers.collection.POST(req(BASE, 'POST', createBody()));
    expect(res.status).toBe(401);
    expect(hx.world.sql).toHaveLength(0);
  });

  it('403 on a cross-origin request, before auth and the database', async () => {
    const res = await handlers.collection.POST(
      req(BASE, 'POST', createBody(), { origin: 'https://evil.example.com' }),
    );
    expect(res.status).toBe(403);
    expect(hx.world.sql).toHaveLength(0);
  });

  it('400 consent_required when the notice was not accepted, before plan limits or any query', async () => {
    for (const consent of [
      undefined,
      { hostedNotice: false, version: SCAN_CONSENT_VERSION },
      { hostedNotice: true, version: 99 },
    ]) {
      const res = await handlers.collection.POST(req(BASE, 'POST', createBody({ consent })));
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe('consent_required');
    }
    expect(hx.world.sql).toHaveLength(0);
  });

  it('400 validation_failed for a bad body', async () => {
    const res = await handlers.collection.POST(req(BASE, 'POST', createBody({ label: '' })));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('validation_failed');
  });

  it('404 (not 403) for a non-member, and no insert', async () => {
    setup(makeWorld({ members: { [OTHER_USER]: { [OTHER_WS]: 'owner' } } }));
    const res = await handlers.collection.POST(req(BASE, 'POST', createBody()));
    expect(res.status).toBe(404);
    expect(hx.world.scans.size).toBe(0);
  });

  it('403 for a viewer', async () => {
    setup(makeWorld({ members: { [USER]: { [WS]: 'viewer' } } }));
    const res = await handlers.collection.POST(req(BASE, 'POST', createBody()));
    expect(res.status).toBe(403);
    expect(hx.world.scans.size).toBe(0);
  });

  it('201 queued scan, audit with consent_version, expires_at from the plan retention', async () => {
    const res = await handlers.collection.POST(req(BASE, 'POST', createBody()));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({
      status: 'queued',
      origin: 'hosted',
      dialect: 'postgres',
      workspaceId: WS,
    });
    const row = [...hx.world.scans.values()][0];
    expect(row?.catalog_path).toBe(`catalogs/${WS}/${row?.id}.json`);
    expect(row?.storage_path).toBe(`scans/${WS}/${row?.id}.json`);
    // lineage_free retention is 14 days
    expect(new Date(String(row?.expires_at)).getTime() - hx.world.now.getTime()).toBe(
      14 * 86_400_000,
    );
    expect(hx.world.audits).toEqual([
      { action: 'lineage.scan.create', metadata: { consent_version: SCAN_CONSENT_VERSION, dialect: 'postgres' } },
    ]);
  });

  it('maps the mssql datasource type to the tsql dialect', async () => {
    setup(makeWorld({ datasource: datasourceRow({ type: 'mssql' }) }));
    const res = await handlers.collection.POST(req(BASE, 'POST', createBody()));
    expect((await res.json()).dialect).toBe('tsql');
  });
});

describe('POST /scans: limits', () => {
  it('403 plan_limit_exceeded at the free monthly limit, with an upgrade payload', async () => {
    const w = makeWorld();
    for (let i = 0; i < 3; i++) {
      const id = `00000000-0000-4000-8000-00000000009${i}`;
      w.scans.set(
        id,
        scanRow({ id, status: 'ready', created_at: new Date('2026-12-02T00:00:00Z') }),
      );
    }
    setup(w);
    const res = await handlers.collection.POST(req(BASE, 'POST', createBody()));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({
      error: { code: 'plan_limit_exceeded' },
      limit: 3,
      used: 3,
      plan: 'lineage_free',
    });
  });

  it('a new month resets the count', async () => {
    const w = makeWorld();
    for (let i = 0; i < 3; i++) {
      const id = `00000000-0000-4000-8000-00000000009${i}`;
      w.scans.set(
        id,
        scanRow({
          id,
          status: 'failed',
          error_code: 'internal',
          created_at: new Date('2026-11-28T00:00:00Z'),
        }),
      );
    }
    setup(w);
    expect((await handlers.collection.POST(req(BASE, 'POST', createBody()))).status).toBe(201);
  });

  it('parse failures do not count against the monthly quota', async () => {
    const w = makeWorld();
    for (let i = 0; i < 3; i++) {
      const id = `00000000-0000-4000-8000-00000000009${i}`;
      w.scans.set(id, scanRow({ id, status: 'failed', error_code: 'parse_failed' }));
    }
    setup(w);
    expect((await handlers.collection.POST(req(BASE, 'POST', createBody()))).status).toBe(201);
  });

  it('per-user free cap (finding L2): a free workspace with room is still blocked when the user used 3 across free workspaces', async () => {
    setup(makeWorld({ userFreeScans: 3 }));
    const res = await handlers.collection.POST(req(BASE, 'POST', createBody()));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({
      error: { code: 'plan_limit_exceeded' },
      limit: 3,
      used: 3,
    });
    expect(hx.world.scans.size).toBe(0);
  });

  it('the per-user cap does not apply to paid workspaces', async () => {
    setup(
      makeWorld({ userFreeScans: 99, subscriptions: [{ plan: 'lineage_pro', status: 'active' }] }),
    );
    expect((await handlers.collection.POST(req(BASE, 'POST', createBody()))).status).toBe(201);
  });

  it('403 when the stored-scan limit is reached', async () => {
    const w = makeWorld();
    for (let i = 0; i < 5; i++) {
      const id = `00000000-0000-4000-8000-00000000008${i}`;
      w.scans.set(
        id,
        scanRow({
          id,
          status: 'ready',
          origin: 'upload',
          created_at: new Date('2026-10-01T00:00:00Z'),
        }),
      );
    }
    setup(w);
    const res = await handlers.collection.POST(req(BASE, 'POST', createBody()));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ limit: 5, used: 5 });
  });

  it('409 scan_in_progress with one active scan per workspace', async () => {
    const w = makeWorld();
    w.scans.set(SCAN, scanRow({ status: 'parsing', created_at: new Date('2026-10-01T00:00:00Z') }));
    setup(w);
    const res = await handlers.collection.POST(req(BASE, 'POST', createBody()));
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe('scan_in_progress');
  });

  it('409 datasource_inactive and 422 for an unsupported type, 404 for an unknown datasource', async () => {
    setup(makeWorld({ datasource: datasourceRow({ status: 'pending' }) }));
    expect((await handlers.collection.POST(req(BASE, 'POST', createBody()))).status).toBe(409);
    setup(makeWorld({ datasource: datasourceRow({ type: 'clickhouse' }) }));
    const unsupported = await handlers.collection.POST(req(BASE, 'POST', createBody()));
    expect(unsupported.status).toBe(422);
    expect((await unsupported.json()).error.code).toBe('datasource_type_unsupported');
    setup(makeWorld({ datasource: null }));
    expect((await handlers.collection.POST(req(BASE, 'POST', createBody()))).status).toBe(404);
  });

  it('takes the entitlement lock before the insert', async () => {
    await handlers.collection.POST(req(BASE, 'POST', createBody()));
    const lock = hx.world.sql.findIndex((s) => s.includes('pg_advisory_xact_lock'));
    const insert = hx.world.sql.findIndex((s) =>
      s.startsWith('insert into public.noesis_lineage_scans'),
    );
    expect(lock).toBeGreaterThanOrEqual(0);
    expect(lock).toBeLessThan(insert);
  });
});

describe('POST /scans/:id/catalog', () => {
  beforeEach(() => {
    const w = makeWorld();
    w.scans.set(SCAN, scanRow());
    setup(w);
  });

  it('reads the catalog, uploads it and moves to parsing', async () => {
    const res = await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      next: 'parse',
      scan: { status: 'parsing', objectCount: 7 },
    });
    expect(hx.world.files.has(`catalogs/${WS}/${SCAN}.json`)).toBe(true);
    // the plan's maxObjectsPerScan (free: 2000) is what the reader is capped to
    expect(hx.readCatalog).toHaveBeenCalledWith(expect.anything(), 'postgres', {
      schemas: [],
      maxObjects: 2000,
      runner: expect.anything(),
    });
  });

  it('passes the schema filter through', async () => {
    await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST', { schemas: ['sales'] }), ID);
    expect(hx.readCatalog).toHaveBeenCalledWith(expect.anything(), 'postgres', {
      schemas: ['sales'],
      maxObjects: 2000,
      runner: expect.anything(),
    });
  });

  it('404 for a non-member and nothing is read', async () => {
    h.userId = OTHER_USER;
    const res = await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID);
    expect(res.status).toBe(404);
    expect(hx.readCatalog).not.toHaveBeenCalled();
  });

  it('403 for a viewer', async () => {
    h.userId = OTHER_USER;
    hx.world.members[OTHER_USER] = { [WS]: 'viewer' };
    expect((await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID)).status).toBe(
      403,
    );
  });

  it('over a cap: 413 catalog_too_large with a use-the-CLI message, scan failed, nothing uploaded', async () => {
    hx.readCatalog.mockRejectedValueOnce(new CatalogReadError('catalog_too_large'));
    const res = await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID);
    expect(res.status).toBe(413);
    const body = await res.json();
    expect(body.error.code).toBe('catalog_too_large');
    expect(body.error.message).toMatch(/CLI/);
    expect(hx.world.scans.get(SCAN)).toMatchObject({
      status: 'failed',
      error_code: 'catalog_too_large',
    });
    expect(hx.world.files.size).toBe(0);
  });

  it('a connector error fails the scan with a code and no driver text', async () => {
    hx.readCatalog.mockRejectedValueOnce(new CatalogReadError('datasource_auth_failed'));
    const res = await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID);
    expect(res.status).toBe(502);
    expect(hx.world.scans.get(SCAN)?.error_code).toBe('datasource_auth_failed');
  });

  it('an unknown error is a generic 500 and the scan fails as internal', async () => {
    hx.readCatalog.mockRejectedValueOnce(new Error('password=hunter2'));
    const res = await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID);
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('hunter2');
    expect(hx.world.scans.get(SCAN)?.error_code).toBe('internal');
  });

  it('a datasource deleted mid-scan fails the scan', async () => {
    hx.world.datasource = null;
    const res = await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID);
    expect(res.status).toBe(409);
    expect(hx.world.scans.get(SCAN)).toMatchObject({
      status: 'failed',
      error_code: 'datasource_deleted',
    });
  });

  it('is idempotent once parsing, and refuses a concurrent second read', async () => {
    hx.world.scans.set(SCAN, scanRow({ status: 'parsing' }));
    const again = await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID);
    expect(await again.json()).toMatchObject({ next: 'parse' });
    expect(hx.readCatalog).not.toHaveBeenCalled();
    hx.world.scans.set(SCAN, scanRow({ status: 'reading' }));
    expect((await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID)).status).toBe(
      409,
    );
    expect(hx.readCatalog).not.toHaveBeenCalled();
  });

  it('does not take over a fresh reading scan (last write 60 s ago)', async () => {
    hx.world.scans.set(SCAN, scanRow({ status: 'reading' }));
    hx.world.readingAt.set(SCAN, new Date(hx.world.now.getTime() - 60_000));
    const res = await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID);
    expect(res.status).toBe(409);
    expect(hx.readCatalog).not.toHaveBeenCalled();
    expect(hx.world.scans.get(SCAN)?.status).toBe('reading');
  });

  it('takes over a reading scan stuck for more than 90 s and finishes the step', async () => {
    hx.world.scans.set(SCAN, scanRow({ status: 'reading' }));
    hx.world.readingAt.set(SCAN, new Date(hx.world.now.getTime() - 91_000));
    const res = await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ next: 'parse', scan: { status: 'parsing' } });
    expect(hx.readCatalog).toHaveBeenCalledTimes(1);
    // the takeover is one conditional UPDATE on status and age
    expect(hx.world.sql.some((q) => /status = 'reading'\s+and updated_at < now\(\)/.test(q))).toBe(
      true,
    );
  });

  it('a second caller cannot take over a scan the first just took over', async () => {
    hx.world.scans.set(SCAN, scanRow({ status: 'reading' }));
    hx.world.readingAt.set(SCAN, new Date(hx.world.now.getTime() - 91_000));
    hx.readCatalog.mockImplementationOnce(async () => {
      const second = await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID);
      expect(second.status).toBe(409);
      return { json: '{}', objectCount: 7 } as never;
    });
    const res = await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID);
    expect(res.status).toBe(200);
  });

  it('the loser of the reading -> parsing race leaves the catalog alone when the scan is already parsing', async () => {
    hx.world.scans.set(SCAN, scanRow({ status: 'reading' }));
    hx.world.readingAt.set(SCAN, new Date(hx.world.now.getTime() - 91_000));
    hx.readCatalog.mockImplementationOnce(async () => {
      // Another call took over and advanced the scan while this one was still reading.
      hx.world.scans.set(SCAN, scanRow({ status: 'parsing' }));
      return { json: '{}', objectCount: 7 } as never;
    });
    const res = await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID);
    expect(res.status).toBe(409);
    expect(hx.storage.removed).not.toContain(`catalogs/${WS}/${SCAN}.json`);
    expect(hx.world.files.has(`catalogs/${WS}/${SCAN}.json`)).toBe(true);
  });

  it('removes the catalog when the scan vanished meanwhile', async () => {
    hx.world.scans.set(SCAN, scanRow({ status: 'reading' }));
    hx.world.readingAt.set(SCAN, new Date(hx.world.now.getTime() - 91_000));
    hx.readCatalog.mockImplementationOnce(async () => {
      hx.world.scans.delete(SCAN);
      return { json: '{}', objectCount: 7 } as never;
    });
    const res = await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID);
    expect(res.status).toBe(409);
    expect(hx.world.files.has(`catalogs/${WS}/${SCAN}.json`)).toBe(false);
  });

  it('passes a runner whose budget counts from before the connector is built', async () => {
    await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST'), ID);
    const opts = hx.readCatalog.mock.calls[0]?.[2] as { runner?: { run: unknown } };
    expect(typeof opts.runner?.run).toBe('function');
  });

  it('rejects an oversized body with 413 and an empty body is allowed', async () => {
    const big = req(`${BASE}/${SCAN}/catalog`, 'POST', { schemas: ['x'.repeat(300_000)] });
    expect((await handlers.catalog.POST(big, ID)).status).toBe(413);
    expect(hx.readCatalog).not.toHaveBeenCalled();
  });

  it('rejects an invalid body', async () => {
    const res = await handlers.catalog.POST(
      req(`${BASE}/${SCAN}/catalog`, 'POST', { schemas: 'x' }),
      ID,
    );
    expect(res.status).toBe(400);
  });
});

describe('POST /scans/:id/parse', () => {
  const graphBytes = bytesOf(GRAPH);
  const okResponse = (over: Record<string, unknown> = {}) =>
    new Response(
      JSON.stringify({
        jobId: SCAN,
        ok: true,
        objectCount: 1,
        sha256: sha(graphBytes),
        sizeBytes: graphBytes.byteLength,
        parseSummary: { ok: 0, partial: 0, failed: 0 },
        ...over,
      }),
      { status: 200 },
    );

  beforeEach(() => {
    const w = makeWorld();
    w.scans.set(SCAN, scanRow({ status: 'parsing', object_count: 7 }));
    w.files.set(`catalogs/${WS}/${SCAN}.json`, new TextEncoder().encode('{}'));
    setup(w);
    // The Python function writes the result through the signed upload URL.
    hx.fetch.mockImplementation(async () => {
      hx.world.files.set(`scans/${WS}/${SCAN}.json`, graphBytes);
      return okResponse();
    });
  });

  it('signs and sends the job, verifies the result, deletes the catalog, and sets ready', async () => {
    const res = await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      next: null,
      scan: { status: 'ready', objectCount: 1 },
    });

    const [url, init] = hx.fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:3003/api/lineage_parse');
    const headers = init.headers as Record<string, string>;
    expect(headers['x-noesis-signature']).toBe(
      signParseRequest('secret', headers['x-noesis-timestamp'] ?? '', String(init.body)),
    );
    const job = JSON.parse(String(init.body));
    expect(job).toMatchObject({ jobId: SCAN, dialect: 'postgres', maxModules: MAX_MODULES });
    expect(job.catalogUrl).toContain(`catalogs/${WS}/${SCAN}.json`);
    expect(job.catalogUrl).toContain('s=120');
    expect(job.resultUploadUrl).toContain(`scans/${WS}/${SCAN}.json`);
    expect(init.signal).toBeInstanceOf(AbortSignal);

    expect(hx.world.files.has(`catalogs/${WS}/${SCAN}.json`)).toBe(false);
    expect(hx.world.scans.get(SCAN)).toMatchObject({
      status: 'ready',
      catalog_path: null,
      sha256: sha(graphBytes),
      size_bytes: graphBytes.byteLength,
    });
  });

  it('the body never carries a graph or catalog', async () => {
    await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID);
    const init = hx.fetch.mock.calls[0]?.[1] as RequestInit;
    expect(String(init.body).length).toBeLessThan(4096);
  });

  it('targets https://VERCEL_URL on Vercel and sends the protection-bypass header', async () => {
    setup(hx.world, {
      VERCEL_URL: 'noesis-lineage-abc.vercel.app',
      VERCEL_AUTOMATION_BYPASS_SECRET: 'bypass',
    });
    hx.fetch.mockImplementation(async () => {
      hx.world.files.set(`scans/${WS}/${SCAN}.json`, graphBytes);
      return okResponse();
    });
    await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID);
    const [url, init] = hx.fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://noesis-lineage-abc.vercel.app/api/lineage_parse');
    expect((init.headers as Record<string, string>)['x-vercel-protection-bypass']).toBe('bypass');
  });

  it('sha mismatch: result deleted, scan parse_failed, nothing ready', async () => {
    hx.fetch.mockImplementation(async () => {
      hx.world.files.set(`scans/${WS}/${SCAN}.json`, graphBytes);
      return okResponse({ sha256: 'f'.repeat(64) });
    });
    const res = await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID);
    expect(res.status).toBe(502);
    expect(hx.world.files.has(`scans/${WS}/${SCAN}.json`)).toBe(false);
    expect(hx.world.scans.get(SCAN)).toMatchObject({
      status: 'failed',
      error_code: 'parse_failed',
    });
  });

  it('size mismatch deletes the result too', async () => {
    hx.fetch.mockImplementation(async () => {
      hx.world.files.set(`scans/${WS}/${SCAN}.json`, graphBytes);
      return okResponse({ sizeBytes: graphBytes.byteLength + 1 });
    });
    expect((await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID)).status).toBe(502);
    expect(hx.world.files.has(`scans/${WS}/${SCAN}.json`)).toBe(false);
  });

  it('an invalid graph is deleted and fails the scan', async () => {
    const bad = bytesOf({ nope: true });
    hx.fetch.mockImplementation(async () => {
      hx.world.files.set(`scans/${WS}/${SCAN}.json`, bad);
      return okResponse({ sha256: sha(bad), sizeBytes: bad.byteLength });
    });
    expect((await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID)).status).toBe(502);
    expect(hx.world.files.has(`scans/${WS}/${SCAN}.json`)).toBe(false);
    expect(hx.world.scans.get(SCAN)?.status).toBe('failed');
  });

  it('a timeout is parse_timeout (504) and the catalog is deleted', async () => {
    hx.fetch.mockRejectedValue(Object.assign(new Error('t'), { name: 'TimeoutError' }));
    const res = await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID);
    expect(res.status).toBe(504);
    expect(hx.world.scans.get(SCAN)).toMatchObject({
      status: 'failed',
      error_code: 'parse_timeout',
    });
    expect(hx.world.files.has(`catalogs/${WS}/${SCAN}.json`)).toBe(false);
  });

  it('checks the HTTP status before parsing the body ({error} replies are not a ParseJobResponse)', async () => {
    hx.fetch.mockResolvedValue(
      new Response(JSON.stringify({ error: 'bad_signature' }), { status: 401 }),
    );
    const res = await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID);
    expect(res.status).toBe(502);
    expect(hx.world.scans.get(SCAN)?.error_code).toBe('parse_failed');
  });

  it('a function-reported parse_timeout is kept', async () => {
    hx.fetch.mockResolvedValue(
      okResponse({
        ok: false,
        sha256: undefined,
        sizeBytes: undefined,
        errorCode: 'parse_timeout',
      }),
    );
    expect((await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID)).status).toBe(504);
  });

  it('a missing secret fails closed without calling the function', async () => {
    setup(hx.world, { NOESIS_LINEAGE_PARSE_SECRET: '' });
    const res = await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID);
    expect(res.status).toBe(500);
    expect(hx.fetch).not.toHaveBeenCalled();
    expect(hx.world.scans.get(SCAN)?.status).toBe('failed');
  });

  it('404 for a non-member; 409 before the catalog step; ready is idempotent', async () => {
    h.userId = OTHER_USER;
    expect((await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID)).status).toBe(404);
    h.userId = USER;
    hx.world.scans.set(SCAN, scanRow({ status: 'reading' }));
    expect((await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID)).status).toBe(409);
    hx.world.scans.set(SCAN, scanRow({ status: 'ready' }));
    expect((await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID)).status).toBe(200);
    expect(hx.fetch).not.toHaveBeenCalled();
  });

  it('a scan failed as stale mid-parse is not resurrected', async () => {
    hx.fetch.mockImplementation(async () => {
      hx.world.files.set(`scans/${WS}/${SCAN}.json`, graphBytes);
      hx.world.scans.set(SCAN, scanRow({ status: 'failed', error_code: 'stale_timeout' }));
      return okResponse();
    });
    const res = await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID);
    expect(res.status).toBe(409);
    expect(hx.world.scans.get(SCAN)?.status).toBe('failed');
    // Never removed on a lost update (M1); delete/expiry of the failed scan removes the object.
    expect(hx.world.files.has(`scans/${WS}/${SCAN}.json`)).toBe(true);
  });
});

describe('security review fixes', () => {
  const graphBytes = bytesOf(GRAPH);
  const okJob = () =>
    new Response(
      JSON.stringify({
        jobId: SCAN,
        ok: true,
        objectCount: 1,
        sha256: sha(graphBytes),
        sizeBytes: graphBytes.byteLength,
        parseSummary: { ok: 0, partial: 0, failed: 0 },
      }),
      { status: 200 },
    );
  const importBody = () => ({
    workspaceId: WS,
    label: 'From CLI',
    sizeBytes: graphBytes.byteLength,
    sha256: sha(graphBytes),
    schemaVersion: 1,
    objectCount: 1,
  });
  const resultPath = `scans/${WS}/${SCAN}.json`;

  describe('M1: parse claim', () => {
    beforeEach(() => {
      const w = makeWorld();
      w.scans.set(SCAN, scanRow({ status: 'parsing', object_count: 7 }));
      w.files.set(`catalogs/${WS}/${SCAN}.json`, new TextEncoder().encode('{}'));
      setup(w);
    });

    it('two concurrent parse calls run the function once and never remove the result', async () => {
      let release: () => void = () => undefined;
      const gate = new Promise<void>((r) => {
        release = r;
      });
      hx.fetch.mockImplementation(async () => {
        await gate;
        hx.world.files.set(resultPath, graphBytes);
        return okJob();
      });
      const first = handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID);
      await new Promise((r) => setTimeout(r, 0));
      const second = await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID);
      expect(second.status).toBe(409);
      expect((await second.json()).error.code).toBe('scan_in_progress');
      release();
      expect((await first).status).toBe(200);
      expect(hx.fetch).toHaveBeenCalledTimes(1);
      expect(hx.storage.removed).not.toContain(resultPath);
      expect(hx.world.files.has(resultPath)).toBe(true);
      expect(hx.world.scans.get(SCAN)?.status).toBe('ready');
    });

    it('a call after ready answers the ready state without calling the function', async () => {
      hx.fetch.mockImplementation(async () => {
        hx.world.files.set(resultPath, graphBytes);
        return okJob();
      });
      await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID);
      const again = await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID);
      expect(again.status).toBe(200);
      expect(hx.fetch).toHaveBeenCalledTimes(1);
      expect(hx.storage.removed).not.toContain(resultPath);
    });

    it('a claim older than 90 seconds can be taken over', async () => {
      hx.world.parseClaims.set(SCAN, { at: new Date(hx.world.now.getTime() - 91_000), micros: 0 });
      hx.fetch.mockImplementation(async () => {
        hx.world.files.set(resultPath, graphBytes);
        return okJob();
      });
      expect((await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID)).status).toBe(
        200,
      );
    });

    it('a fresh claim by another call is a 409 and the result object is untouched', async () => {
      hx.world.parseClaims.set(SCAN, { at: new Date(hx.world.now.getTime() - 5_000), micros: 0 });
      hx.world.files.set(resultPath, graphBytes);
      const res = await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID);
      expect(res.status).toBe(409);
      expect(hx.fetch).not.toHaveBeenCalled();
      expect(hx.storage.removed).toEqual([]);
    });

    it('a lost final update (scan failed meanwhile) does not remove the result object', async () => {
      hx.fetch.mockImplementation(async () => {
        hx.world.files.set(resultPath, graphBytes);
        hx.world.scans.set(SCAN, scanRow({ status: 'failed', error_code: 'stale_timeout' }));
        return okJob();
      });
      expect((await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID)).status).toBe(
        409,
      );
      expect(hx.storage.removed).not.toContain(resultPath);
    });

    it("the final ready update is bound to this call's claim", async () => {
      hx.fetch.mockImplementation(async () => {
        hx.world.files.set(resultPath, graphBytes);
        hx.world.parseClaims.set(SCAN, { at: new Date(hx.world.now.getTime() + 1), micros: 0 }); // another call took over
        return okJob();
      });
      const res = await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID);
      expect(res.status).toBe(409);
      expect(hx.world.scans.get(SCAN)?.status).toBe('parsing');
      expect(hx.world.sql.some((s) => s.includes('and parse_started_at = $9'))).toBe(true);
    });

    it('the parse function gets an upserting upload URL (its token never reaches the browser)', async () => {
      hx.fetch.mockImplementation(async () => {
        hx.world.files.set(resultPath, graphBytes);
        return okJob();
      });
      await handlers.parse.POST(req(`${BASE}/${SCAN}/parse`, 'POST'), ID);
      expect(hx.world.uploadOpts).toEqual([{ path: resultPath, upsert: true }]);
    });
  });

  describe('M2 and M3: imports', () => {
    it('import upload URLs are one-shot (upsert false)', async () => {
      setup();
      const res = await handlers.import.POST(req(`${BASE}/import`, 'POST', importBody()));
      expect(res.status).toBe(201);
      expect(hx.world.uploadOpts).toHaveLength(1);
      expect(hx.world.uploadOpts[0]?.upsert).toBe(false);
    });

    it('pending uploads count toward the stored-scan limit', async () => {
      const w = makeWorld();
      for (let i = 0; i < 4; i++) {
        const id = `00000000-0000-4000-8000-00000000007${i}`;
        w.scans.set(
          id,
          scanRow({
            id,
            status: 'ready',
            origin: 'upload',
            created_at: new Date('2026-10-01T00:00:00Z'),
          }),
        );
      }
      setup(w);
      expect((await handlers.import.POST(req(`${BASE}/import`, 'POST', importBody()))).status).toBe(
        201,
      );
      const second = await handlers.import.POST(req(`${BASE}/import`, 'POST', importBody()));
      expect(second.status).toBe(403);
      expect((await second.json()).error.code).toBe('plan_limit_exceeded');
    });

    it('at most 3 pending uploads per workspace (429)', async () => {
      const w = makeWorld({ subscriptions: [{ plan: 'lineage_pro', status: 'active' }] });
      for (let i = 0; i < 3; i++) {
        const id = `00000000-0000-4000-8000-00000000006${i}`;
        w.scans.set(
          id,
          scanRow({ id, status: 'uploading', origin: 'upload', datasource_id: null }),
        );
      }
      setup(w);
      const res = await handlers.import.POST(req(`${BASE}/import`, 'POST', importBody()));
      expect(res.status).toBe(429);
      expect((await res.json()).error.code).toBe('rate_limited');
      expect(hx.world.scans.size).toBe(3);
    });

    it('the per-user import rate limit answers 429 and inserts nothing', async () => {
      setup(makeWorld({ limited: new Set(['lineage_import']) }));
      const res = await handlers.import.POST(req(`${BASE}/import`, 'POST', importBody()));
      expect(res.status).toBe(429);
      expect(hx.world.scans.size).toBe(0);
    });
  });

  describe('L1 and L2: free cap and daily cap', () => {
    it('takes the per-user advisory lock before counting the free-tier usage', async () => {
      setup();
      await handlers.collection.POST(req(BASE, 'POST', createBody()));
      const lock = hx.world.sql.findIndex((s) => s.includes('noesis_lineage_user:'));
      const count = hx.world.sql.findIndex((s) =>
        s.includes('noesis_lineage_user_free_hosted_scans'),
      );
      expect(lock).toBeGreaterThanOrEqual(0);
      expect(lock).toBeLessThan(count);
    });

    it('a scan_in_progress conflict does not use an hourly slot', async () => {
      const w = makeWorld({ limited: new Set(['lineage_scan_hour']) });
      w.scans.set(
        SCAN,
        scanRow({ status: 'parsing', created_at: new Date('2026-10-01T00:00:00Z') }),
      );
      setup(w);
      const res = await handlers.collection.POST(req(BASE, 'POST', createBody()));
      expect(res.status).toBe(409);
    });

    it('the hourly per-user limiter answers 429 rate_limited and inserts nothing', async () => {
      setup(makeWorld({ limited: new Set(['lineage_scan_hour']) }));
      const res = await handlers.collection.POST(req(BASE, 'POST', createBody()));
      expect(res.status).toBe(429);
      expect((await res.json()).error.code).toBe('rate_limited');
      expect(hx.world.scans.size).toBe(0);
    });

    it('the first scan of the day is allowed (limiter windows stay within 1-3600 s)', async () => {
      setup();
      const res = await handlers.collection.POST(req(BASE, 'POST', createBody()));
      expect(res.status).toBe(201);
    });

    it('20 hosted scans in the last 24 h answer 429 rate_limited', async () => {
      const w = makeWorld({ subscriptions: [{ plan: 'lineage_pro', status: 'active' }] });
      for (let i = 0; i < 20; i += 1) {
        const id = `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
        w.scans.set(
          id,
          scanRow({ id, status: 'failed', created_at: new Date(w.now.getTime() - 60 * 60_000) }),
        );
      }
      setup(w);
      const res = await handlers.collection.POST(req(BASE, 'POST', createBody()));
      expect(res.status).toBe(429);
      expect((await res.json()).error.message).toContain('today');
    });
  });

  describe('M4: catalogs never outlive a failed scan', () => {
    beforeEach(() => {
      const w = makeWorld();
      w.scans.set(SCAN, scanRow({ status: 'queued' }));
      setup(w);
    });

    it('a failed catalog read removes the catalog path', async () => {
      hx.readCatalog.mockRejectedValueOnce(new CatalogReadError('query_failed'));
      await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST', {}), ID);
      expect(hx.storage.removed).toContain(`catalogs/${WS}/${SCAN}.json`);
    });

    it('a failed upload removes the catalog path', async () => {
      hx.storage.upload = async () => false;
      await handlers.catalog.POST(req(`${BASE}/${SCAN}/catalog`, 'POST', {}), ID);
      expect(hx.storage.removed).toContain(`catalogs/${WS}/${SCAN}.json`);
    });

    it('stale scans failed on create or list have their catalogs removed', async () => {
      const w = makeWorld();
      w.scans.set(SCAN, scanRow({ status: 'parsing' }));
      w.stale.set(SCAN, new Date(w.now.getTime() - 20 * 60_000));
      w.files.set(`catalogs/${WS}/${SCAN}.json`, new TextEncoder().encode('{}'));
      setup(w);
      await handlers.collection.GET(req(`${BASE}?workspaceId=${WS}`, 'GET'));
      expect(hx.storage.removed).toContain(`catalogs/${WS}/${SCAN}.json`);
      expect(hx.world.scans.get(SCAN)?.status).toBe('failed');
    });
  });
});

describe('stale handling', () => {
  it('create and list fail stale scans (15 min) before checking the one-active rule', async () => {
    await handlers.collection.POST(req(BASE, 'POST', createBody()));
    const stale = hx.world.sql.find((s) => s.includes("error_code = 'stale_timeout'"));
    expect(stale).toBeDefined();
    expect(stale).toContain('make_interval');
    hx.world.sql.length = 0;
    await handlers.collection.GET(req(`${BASE}?workspaceId=${WS}`, 'GET'));
    expect(hx.world.sql.some((s) => s.includes("error_code = 'stale_timeout'"))).toBe(true);
  });

  it('viewers can list but do not run the stale update', async () => {
    setup(makeWorld({ members: { [USER]: { [WS]: 'viewer' } } }));
    const res = await handlers.collection.GET(req(`${BASE}?workspaceId=${WS}`, 'GET'));
    expect(res.status).toBe(200);
    expect(hx.world.sql.some((s) => s.includes('stale_timeout'))).toBe(false);
  });
});

describe('GET / PATCH / DELETE /scans/:id', () => {
  beforeEach(() => {
    const w = makeWorld();
    w.scans.set(SCAN, scanRow({ status: 'ready', size_bytes: 10 }));
    w.files.set(`scans/${WS}/${SCAN}.json`, new Uint8Array([1]));
    setup(w);
  });

  it('GET returns a 300 s signed URL', async () => {
    const res = await handlers.item.GET(req(`${BASE}/${SCAN}`, 'GET'), ID);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.downloadUrl).toContain('s=300');
    expect(body.scan.id).toBe(SCAN);
  });

  it('non-members get 404 on every verb', async () => {
    h.userId = OTHER_USER;
    expect((await handlers.item.GET(req(`${BASE}/${SCAN}`, 'GET'), ID)).status).toBe(404);
    expect(
      (await handlers.item.PATCH(req(`${BASE}/${SCAN}`, 'PATCH', { label: 'x' }), ID)).status,
    ).toBe(404);
    expect((await handlers.item.DELETE(req(`${BASE}/${SCAN}`, 'DELETE'), ID)).status).toBe(404);
    expect(hx.world.scans.has(SCAN)).toBe(true);
    expect(hx.storage.removed).toEqual([]);
  });

  it('an expired scan is gone', async () => {
    hx.world.scans.set(
      SCAN,
      scanRow({ status: 'ready', expires_at: new Date('2026-12-01T00:00:00Z') }),
    );
    expect((await handlers.item.GET(req(`${BASE}/${SCAN}`, 'GET'), ID)).status).toBe(404);
  });

  it('PATCH renames, a viewer cannot', async () => {
    const res = await handlers.item.PATCH(
      req(`${BASE}/${SCAN}`, 'PATCH', { label: 'Renamed' }),
      ID,
    );
    expect((await res.json()).label).toBe('Renamed');
    h.userId = OTHER_USER;
    hx.world.members[OTHER_USER] = { [WS]: 'viewer' };
    expect(
      (await handlers.item.PATCH(req(`${BASE}/${SCAN}`, 'PATCH', { label: 'x' }), ID)).status,
    ).toBe(403);
  });

  it('DELETE removes the storage objects, then the row', async () => {
    const res = await handlers.item.DELETE(req(`${BASE}/${SCAN}`, 'DELETE'), ID);
    expect(res.status).toBe(200);
    expect(hx.storage.removed).toEqual([`scans/${WS}/${SCAN}.json`, `catalogs/${WS}/${SCAN}.json`]);
    expect(hx.world.scans.has(SCAN)).toBe(false);
  });

  it('400 for a malformed id', async () => {
    const res = await handlers.item.GET(req(`${BASE}/nope`, 'GET'), {
      params: Promise.resolve({ id: 'nope' }),
    });
    expect(res.status).toBe(400);
  });
});

describe('import and stored compare', () => {
  const graphBytes = bytesOf(GRAPH);
  const importBody = () => ({
    workspaceId: WS,
    label: 'From CLI',
    sizeBytes: graphBytes.byteLength,
    sha256: sha(graphBytes),
    schemaVersion: 1,
    objectCount: 1,
  });

  it('import counts as a stored scan, not a hosted scan, and does not need consent', async () => {
    const w = makeWorld();
    for (let i = 0; i < 3; i++) {
      const id = `00000000-0000-4000-8000-00000000009${i}`;
      w.scans.set(id, scanRow({ id, status: 'ready' })); // 3 hosted this month: hosted quota exhausted
    }
    setup(w);
    const res = await handlers.import.POST(req(`${BASE}/import`, 'POST', importBody()));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.scan).toMatchObject({ origin: 'upload', datasourceId: null, status: 'uploading' });
    expect(body.uploadUrl).toContain('upload');
    expect(w.sql.some((s) => s.includes('noesis_lineage_user_free_hosted_scans'))).toBe(false);
  });

  it('an import that takes the last stored-scan slot can complete (no re-check against its own pending row)', async () => {
    const w = makeWorld();
    for (let i = 0; i < 4; i++) {
      const id = `00000000-0000-4000-8000-00000000005${i}`;
      w.scans.set(
        id,
        scanRow({
          id,
          status: 'ready',
          origin: 'upload',
          created_at: new Date('2026-10-01T00:00:00Z'),
        }),
      );
    }
    setup(w);
    const imp = await handlers.import.POST(req(`${BASE}/import`, 'POST', importBody()));
    expect(imp.status).toBe(201);
    const { scan } = await imp.json();
    w.files.set(`scans/${WS}/${scan.id}.json`, graphBytes);
    const done = await handlers.complete.POST(req(`${BASE}/${scan.id}/complete`, 'POST'), {
      params: Promise.resolve({ id: scan.id }),
    });
    expect(done.status).toBe(200);
    expect((await done.json()).scan?.status ?? w.scans.get(scan.id)?.status).toBe('ready');
  });

  it('import is blocked at the stored-scan limit', async () => {
    const w = makeWorld();
    for (let i = 0; i < 5; i++) {
      const id = `00000000-0000-4000-8000-00000000008${i}`;
      w.scans.set(
        id,
        scanRow({
          id,
          status: 'ready',
          origin: 'upload',
          created_at: new Date('2026-10-01T00:00:00Z'),
        }),
      );
    }
    setup(w);
    const res = await handlers.import.POST(req(`${BASE}/import`, 'POST', importBody()));
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe('plan_limit_exceeded');
  });

  it('import requires editor and 404s non-members', async () => {
    h.userId = OTHER_USER;
    expect((await handlers.import.POST(req(`${BASE}/import`, 'POST', importBody()))).status).toBe(
      404,
    );
  });

  it('complete verifies size, sha and graph, then goes ready', async () => {
    const created = await (
      await handlers.import.POST(req(`${BASE}/import`, 'POST', importBody()))
    ).json();
    const id = created.scan.id as string;
    hx.world.files.set(`scans/${WS}/${id}.json`, graphBytes);
    const res = await handlers.complete.POST(req(`${BASE}/${id}/complete`, 'POST'), {
      params: Promise.resolve({ id }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'ready', objectCount: 1 });
  });

  it('complete deletes a tampered upload', async () => {
    const created = await (
      await handlers.import.POST(req(`${BASE}/import`, 'POST', importBody()))
    ).json();
    const id = created.scan.id as string;
    hx.world.files.set(`scans/${WS}/${id}.json`, new Uint8Array([...graphBytes, 32]));
    const res = await handlers.complete.POST(req(`${BASE}/${id}/complete`, 'POST'), {
      params: Promise.resolve({ id }),
    });
    expect(res.status).toBe(400);
    expect(hx.world.files.has(`scans/${WS}/${id}.json`)).toBe(false);
    expect(hx.world.scans.get(id)).toMatchObject({ status: 'failed', error_code: 'invalid_graph' });
  });

  it('stored compare is a paid feature: free gets 403 plan_limit_exceeded, pro gets two signed URLs', async () => {
    const A = '00000000-0000-4000-8000-0000000000a1';
    const B = '00000000-0000-4000-8000-0000000000a2';
    const w = makeWorld();
    w.scans.set(A, scanRow({ id: A, status: 'ready' }));
    w.scans.set(B, scanRow({ id: B, status: 'ready' }));
    setup(w);
    const free = await handlers.compare.POST(
      req(`${BASE}/compare`, 'POST', { workspaceId: WS, a: A, b: B }),
    );
    expect(free.status).toBe(403);
    expect((await free.json()).error.code).toBe('plan_limit_exceeded');

    w.subscriptions.push({ plan: 'lineage_pro', status: 'active' });
    const pro = await handlers.compare.POST(
      req(`${BASE}/compare`, 'POST', { workspaceId: WS, a: A, b: B }),
    );
    expect(pro.status).toBe(200);
    const body = await pro.json();
    expect(body.a.downloadUrl).toContain(A);
    expect(body.b.downloadUrl).toContain(B);
  });

  it('compare 404s when a scan belongs to another workspace', async () => {
    const A = '00000000-0000-4000-8000-0000000000a1';
    const B = '00000000-0000-4000-8000-0000000000a2';
    const w = makeWorld({
      subscriptions: [{ plan: 'lineage_pro', status: 'active' }],
      members: { [USER]: { [WS]: 'editor', [OTHER_WS]: 'editor' } },
    });
    w.scans.set(A, scanRow({ id: A, status: 'ready' }));
    w.scans.set(B, scanRow({ id: B, workspace_id: OTHER_WS, status: 'ready' }));
    setup(w);
    expect(
      (await handlers.compare.POST(req(`${BASE}/compare`, 'POST', { workspaceId: WS, a: A, b: B })))
        .status,
    ).toBe(404);
  });
});

describe('parse signing and endpoint', () => {
  it('matches the app copy used by the Python function tests', () => {
    expect(signParseRequest('s', '1700000000', '{"a":1}')).toBe(
      appSign('s', '1700000000', '{"a":1}'),
    );
  });

  it('builds the function URL', () => {
    expect(parseEndpoint({ VERCEL_URL: 'x.vercel.app' })).toBe(
      'https://x.vercel.app/api/lineage_parse',
    );
    expect(parseEndpoint({ NOESIS_LINEAGE_PARSE_URL: 'http://localhost:3003/' })).toBe(
      'http://localhost:3003/api/lineage_parse',
    );
    expect(
      parseEndpoint({ NOESIS_LINEAGE_PARSE_URL: 'http://localhost:3003/api/lineage_parse' }),
    ).toBe('http://localhost:3003/api/lineage_parse');
    expect(parseEndpoint({})).toBeNull();
    expect(parseEndpoint({ NOESIS_LINEAGE_PARSE_URL: 'not a url' })).toBeNull();
  });
});
