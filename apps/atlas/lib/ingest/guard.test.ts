import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import type { IngestDb } from './db';
import { assertSourceApproved } from './guard';
import { isKnownSourceSlug, registry } from './registry';

const ID = '11111111-1111-4111-8111-111111111111';

function dbReturning(row: Record<string, unknown> | null, error: { message: string } | null = null): { db: IngestDb; reads: string[] } {
  const reads: string[] = [];
  const chain = {
    eq: (_c: string, v: string) => {
      reads.push(v);
      return chain;
    },
    maybeSingle: () => Promise.resolve({ data: row, error }),
  };
  const db = { from: () => ({ select: () => chain }), rpc: () => Promise.reject(new Error('no rpc')) } as unknown as IngestDb;
  return { db, reads };
}

const approved = {
  id: ID,
  slug: 'osm',
  name: 'OpenStreetMap',
  status: 'approved',
  licence: 'ODbL 1.0',
  attribution: '© OpenStreetMap contributors',
  approval_note: 'User decision',
  approved_on: '2026-12-03',
  paused_at: null,
  last_ingested_at: null,
};

describe('assertSourceApproved', () => {
  it('returns the source when approved, licensed and not paused', async () => {
    const { db } = dbReturning(approved);
    const s = await assertSourceApproved(db, 'osm');
    expect(s).toMatchObject({ id: ID, slug: 'osm', attribution: '© OpenStreetMap contributors' });
  });

  it('refuses igr_mh and retired maharera without reading the database, even if a row says approved', async () => {
    for (const bad of ['igr_mh', 'maharera', 'residex']) {
      const { db, reads } = dbReturning({ ...approved, slug: bad });
      await expect(assertSourceApproved(db, bad)).rejects.toMatchObject({ code: 'source_rejected' });
      expect(reads).toHaveLength(0);
    }
  });

  it('refuses unknown slugs without reading the database', async () => {
    const { db, reads } = dbReturning(approved);
    await expect(assertSourceApproved(db, 'something_else')).rejects.toMatchObject({ code: 'unknown_source' });
    expect(reads).toHaveLength(0);
  });

  it('refuses blocked, empty-licence, undated and paused sources', async () => {
    await expect(assertSourceApproved(dbReturning({ ...approved, status: 'blocked' }).db, 'osm')).rejects.toMatchObject({
      code: 'source_not_approved',
    });
    await expect(assertSourceApproved(dbReturning({ ...approved, licence: '  ' }).db, 'osm')).rejects.toMatchObject({
      code: 'source_not_approved',
    });
    await expect(assertSourceApproved(dbReturning({ ...approved, approved_on: null }).db, 'osm')).rejects.toMatchObject({
      code: 'source_not_approved',
    });
    await expect(
      assertSourceApproved(dbReturning({ ...approved, paused_at: '2026-12-04T00:00:00Z' }).db, 'osm'),
    ).rejects.toMatchObject({ code: 'source_paused' });
  });

  it('maps missing rows and read errors to fixed codes', async () => {
    await expect(assertSourceApproved(dbReturning(null).db, 'osm')).rejects.toMatchObject({ code: 'source_not_found' });
    await expect(assertSourceApproved(dbReturning(null, { message: 'secret detail' }).db, 'osm')).rejects.toMatchObject({
      code: 'rpc_failed',
    });
  });
});

describe('registry', () => {
  it('contains only open-source and open-government modules (no maharera or igr)', () => {
    expect(Object.keys(registry).sort()).toEqual(['data_gov_in', 'osm_boundaries', 'osm_features', 'rbi_hpi']);
    expect(isKnownSourceSlug('igr_mh')).toBe(false);
    expect(isKnownSourceSlug('maharera')).toBe(false);
    expect(isKnownSourceSlug('osm')).toBe(true);
    expect(isKnownSourceSlug('data_gov_in')).toBe(true);
  });
});
