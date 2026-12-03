import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { IngestError } from './errors';
import type { MaharaCursor } from './cursor';
import {
  assertAccessConfirmed,
  classifyPromoter,
  fetchBatch,
  isRejected,
  normalise,
  parseDate,
  preflight,
  toRpcRow,
  type NormalisedProject,
} from './maharera';

// Hand-made fixtures: invented values, not scraped data.
const base = {
  registrationNo: ' p51800099999 ',
  projectName: '  Fixture   Heights <b>Phase 1</b> ',
  promoterType: 'Company (Pvt Ltd)',
  promoterName: 'Example Developers Pvt Ltd',
  district: 'Mumbai Suburban',
  taluka: 'Andheri',
  village: 'Marol',
  locality: 'Andheri East',
  pincode: '400059',
  status: 'New Project',
  registrationDate: '15-03-2024',
  proposedCompletionOriginal: '2028-12-31',
  proposedCompletionRevised: '31/03/2029',
  totalUnits: '120',
  latitude: '19.1136',
  longitude: '72.8697',
  // Not in the allow-list: must never surface.
  promoterPhone: '9999999999',
  promoterPan: 'ABCDE1234F',
  promoterAddress: '1 Imaginary Street',
};

function ok(row: unknown): NormalisedProject {
  const r = normalise(row);
  if (isRejected(r)) throw new Error(`rejected: ${r.reason}`);
  return r;
}

describe('normalise', () => {
  it('maps a company project and strips markup and whitespace', () => {
    const p = ok(base);
    expect(p.externalRef).toBe('P51800099999');
    expect(p.registrationNoOriginal).toBe('p51800099999');
    expect(p.name).toBe('Fixture Heights Phase 1');
    expect(p.promoterType).toBe('company');
    expect(p.developer).toBe('Example Developers Pvt Ltd');
    expect(p.registrationDate).toBe('2024-03-15');
    expect(p.completionDateOriginal).toBe('2028-12-31');
    expect(p.possessionDate).toBe('2029-03-31');
    expect(p.totalUnits).toBe(120);
    expect(p.lat).toBe(19.1136);
    expect(p.lon).toBe(72.8697);
    expect(p.pincode).toBe('400059');
  });

  it('never carries fields outside the allow-list', () => {
    const p = ok(base);
    const blob = JSON.stringify([p, toRpcRow(p)]);
    expect(blob).not.toContain('9999999999');
    expect(blob).not.toContain('ABCDE1234F');
    expect(blob).not.toContain('Imaginary');
  });

  it('hides the promoter name for individuals and unknown types (Q7)', () => {
    const ind = ok({ ...base, promoterType: 'Individual', promoterName: 'Some Person' });
    expect(ind.promoterType).toBe('individual');
    expect(ind.developer).toBeNull();
    const unk = ok({ ...base, promoterType: undefined, promoterName: 'Some Person' });
    expect(unk.promoterType).toBe('unknown');
    expect(unk.developer).toBeNull();
    expect(JSON.stringify(toRpcRow(ind))).not.toContain('Some Person');
  });

  it('stores no name unless the promoter is a positively identified legal entity (Q7 allow-list)', () => {
    for (const t of ['Proprietary Concern', 'Others', 'Joint Venture', 'Co-owner', 'Landowner', 'Person', 'Sole Owner', 'Proprietorship']) {
      const p = ok({ ...base, promoterType: t, promoterName: 'Some Person' });
      expect(p.developer, t).toBeNull();
      expect(JSON.stringify(toRpcRow(p)), t).not.toContain('Some Person');
    }
    expect(ok({ ...base, promoterType: 'Proprietary Concern' }).promoterType).toBe('individual');
    expect(ok({ ...base, promoterType: 'Sole Owner' }).promoterType).toBe('individual');
  });

  it('keeps names for llp, partnership, trust, society, authority', () => {
    for (const [t, expected] of [
      ['LLP', 'llp'],
      ['Partnership Firm', 'partnership'],
      ['Trust', 'trust'],
      ['Co-operative Society', 'society'],
      ['Government Authority', 'authority'],
    ] as const) {
      const p = ok({ ...base, promoterType: t });
      expect(p.promoterType).toBe(expected);
      expect(p.developer).toBe('Example Developers Pvt Ltd');
    }
  });

  it('applies length caps', () => {
    const p = ok({ ...base, projectName: 'x'.repeat(500), promoterName: 'y'.repeat(500), locality: 'z'.repeat(500) });
    expect(p.name.length).toBe(200);
    expect(p.developer?.length).toBe(200);
    expect(p.locality?.length).toBe(120);
  });

  it('rejects with fixed reasons', () => {
    expect(normalise(null)).toEqual({ rejected: true, reason: 'not_an_object' });
    expect(normalise([])).toEqual({ rejected: true, reason: 'not_an_object' });
    expect(normalise({ ...base, registrationNo: '' })).toEqual({ rejected: true, reason: 'bad_registration_no' });
    expect(normalise({ ...base, registrationNo: 'a b' })).toEqual({ rejected: true, reason: 'bad_registration_no' });
    expect(normalise({ ...base, projectName: '   ' })).toEqual({ rejected: true, reason: 'bad_name' });
    expect(normalise({ ...base, registrationDate: '31-02-2024' })).toEqual({ rejected: true, reason: 'bad_registration_date' });
    expect(normalise({ ...base, district: 'Pune' })).toEqual({ rejected: true, reason: 'out_of_scope_district' });
  });

  it('nulls bad optional fields instead of rejecting', () => {
    const p = ok({
      ...base,
      pincode: '4000',
      totalUnits: '12.5',
      latitude: '0',
      longitude: '0',
      proposedCompletionRevised: 'soon',
      status: '<script>',
    });
    expect(p.pincode).toBeNull();
    expect(p.totalUnits).toBeNull();
    expect(p.possessionDate).toBeNull();
    expect(p.status).toBeNull();
    // 0,0 is a valid number pair for the parser; the database drops it as outside MMR.
    expect(p.lat).toBe(0);
  });

  it('requires both coordinates', () => {
    const p = ok({ ...base, longitude: undefined });
    expect(p.lat).toBeNull();
    expect(p.lon).toBeNull();
  });

  it('canonicalises district spellings', () => {
    expect(ok({ ...base, district: 'MUMBAI CITY' }).district).toBe('Mumbai City');
    expect(ok({ ...base, district: 'Raigarh' }).district).toBe('Raigad');
  });

  it('computes no content hash (the database does)', () => {
    expect(Object.keys(ok(base))).not.toContain('contentHash');
  });

  it('RPC row is scalar-only with minimal raw', () => {
    const row = toRpcRow(ok(base));
    for (const [k, v] of Object.entries(row)) {
      if (k !== 'raw') expect(typeof v === 'object' && v !== null).toBe(false);
    }
    expect(row.raw).toEqual({ external_ref_original: 'p51800099999', status_raw: 'New Project' });
  });
});

describe('helpers', () => {
  it('parseDate accepts three formats and rejects impossible dates', () => {
    expect(parseDate('2024-02-29')).toBe('2024-02-29');
    expect(parseDate('01-12-2025')).toBe('2025-12-01');
    expect(parseDate('1/2/2025')).toBe('2025-02-01');
    expect(parseDate('2023-02-29')).toBeNull();
    expect(parseDate('1850-01-01')).toBeNull();
    expect(parseDate(undefined)).toBeNull();
  });

  it('classifyPromoter', () => {
    expect(classifyPromoter('Proprietorship')).toBe('individual');
    expect(classifyPromoter('')).toBe('unknown');
    expect(classifyPromoter('Something else')).toBe('other');
  });
});

describe('fetcher is disabled', () => {
  const cursor: MaharaCursor = { v: 1, since: '2024-01-01', district: null, page: 0, watermark: null, done: false };
  const get = vi.fn();
  const fetcher = { get, requests: 0 };

  it('fetchBatch throws source_access_not_confirmed even with a perfect approval note', async () => {
    const note = 'MahaRERA access confirmed: letter 2026-12-20';
    await expect(fetchBatch(cursor, { source: { approvalNote: note }, fetcher })).rejects.toMatchObject({
      code: 'source_access_not_confirmed',
    });
    expect(() => assertAccessConfirmed({ approvalNote: note })).toThrow(IngestError);
    expect(get).not.toHaveBeenCalled();
  });

  it('preflight makes no request while disabled', async () => {
    await expect(preflight({ source: { approvalNote: null }, fetcher })).rejects.toMatchObject({
      code: 'source_access_not_confirmed',
    });
    expect(get).not.toHaveBeenCalled();
  });

  it('is not enabled by an environment variable', async () => {
    vi.stubEnv('MAHARERA_ACCESS_CONFIRMED', 'true');
    vi.stubEnv('NOESIS_MAHARERA_ENABLED', '1');
    await expect(
      fetchBatch(cursor, { source: { approvalNote: 'MahaRERA access confirmed: x' }, fetcher }),
    ).rejects.toMatchObject({ code: 'source_access_not_confirmed' });
    vi.unstubAllEnvs();
  });
});
