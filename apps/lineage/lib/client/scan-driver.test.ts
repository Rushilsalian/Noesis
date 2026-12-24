import { describe, expect, it, vi } from 'vitest';
import { SCAN_CONSENT_VERSION } from '@noesis/shared';
import { driveScan, scanErrorText, type ScanStep } from './scan-driver';

const WS = '33333333-3333-4333-8333-333333333333';
const DS = '55555555-5555-4555-8555-555555555555';
const ID = '66666666-6666-4666-8666-666666666666';

const scan = (status: string, over: Record<string, unknown> = {}) => ({
  id: ID,
  workspaceId: WS,
  datasourceId: DS,
  origin: 'hosted',
  label: 'x',
  dialect: 'postgres',
  status,
  objectCount: status === 'queued' ? null : 3,
  errorCode: null,
  createdAt: '2026-12-11T00:00:00.000Z',
  finishedAt: null,
  expiresAt: '2026-12-25T00:00:00.000Z',
  ...over,
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const input = { workspaceId: WS, datasourceId: DS, label: 'Nightly' };

describe('driveScan', () => {
  it('runs create, catalog and parse in order and reports progress', async () => {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method} ${url}`);
      if (url.endsWith('/scans')) return json(scan('queued'), 201);
      if (url.endsWith('/catalog')) return json({ scan: scan('parsing'), next: 'parse' });
      return json({ scan: scan('ready'), next: null });
    });
    const steps: ScanStep[] = [];
    const out = await driveScan(input, (s) => steps.push(s), { fetchImpl });
    expect(out.ok).toBe(true);
    expect(steps).toEqual(['creating', 'reading', 'parsing', 'done']);
    expect(calls).toEqual([
      'POST /api/v1/lineage/scans',
      `POST /api/v1/lineage/scans/${ID}/catalog`,
      `POST /api/v1/lineage/scans/${ID}/parse`,
    ]);
    // the consent version is always sent; the browser never sends a plan or price
    const body = JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body));
    expect(body.consent).toEqual({ hostedNotice: true, version: SCAN_CONSENT_VERSION });
  });

  it('plan_limit_exceeded carries the upgrade payload', async () => {
    const fetchImpl = vi.fn(async () =>
      json(
        {
          error: { code: 'plan_limit_exceeded', message: 'The plan limit has been reached', requestId: 'r' },
          limit: 3,
          used: 3,
          plan: 'lineage_free',
          resetAt: '2027-01-01T00:00:00.000Z',
        },
        403,
      ),
    );
    const out = await driveScan(input, () => undefined, { fetchImpl });
    expect(out).toMatchObject({ ok: false, failure: { code: 'plan_limit_exceeded', planLimit: { limit: 3, used: 3 } } });
  });

  it('a dropped connection mid-scan is resumable from the failed step', async () => {
    let n = 0;
    const fetchImpl = vi.fn(async (url: string) => {
      n += 1;
      if (url.endsWith('/scans')) return json(scan('queued'), 201);
      if (url.endsWith('/catalog')) return json({ scan: scan('parsing'), next: 'parse' });
      if (n === 3) throw new TypeError('network');
      return json({ scan: scan('ready'), next: null });
    });
    const first = await driveScan(input, () => undefined, { fetchImpl });
    expect(first).toMatchObject({ ok: false, failure: { code: 'network', resumeFrom: 'parse', scanId: ID } });
    const resumed = await driveScan(input, () => undefined, { fetchImpl, resume: { scanId: ID, from: 'parse' } });
    expect(resumed.ok).toBe(true);
  });

  it('a server-side failure is not resumable and keeps the code', async () => {
    const fetchImpl = vi.fn(async (url: string) =>
      url.endsWith('/scans')
        ? json(scan('queued'), 201)
        : json({ error: { code: 'catalog_too_large', message: 'Use the free CLI instead.', requestId: 'r' } }, 413),
    );
    const out = await driveScan(input, () => undefined, { fetchImpl });
    expect(out).toMatchObject({ ok: false, failure: { code: 'catalog_too_large', resumeFrom: null, scanId: ID } });
  });

  it('409 scan_in_progress on create is surfaced', async () => {
    const fetchImpl = vi.fn(async () =>
      json({ error: { code: 'scan_in_progress', message: 'A scan is already running for this workspace.', requestId: 'r' } }, 409),
    );
    const out = await driveScan(input, () => undefined, { fetchImpl });
    expect(out).toMatchObject({ ok: false, failure: { code: 'scan_in_progress' } });
  });

  it('error texts never fall through to raw codes', () => {
    expect(scanErrorText('stale_timeout')).toMatch(/stopped/);
    expect(scanErrorText('catalog_too_large')).toMatch(/CLI/);
    expect(scanErrorText(null)).toBe('The scan failed.');
  });
});
