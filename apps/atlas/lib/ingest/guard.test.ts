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
  slug: 'maharera',
  name: 'MahaRERA',
  status: 'approved',
  licence: 'Copyright policy ...',
  attribution: 'Source: MahaRERA',
  approval_note: 'User decision',
  approved_on: '2026-12-03',
  paused_at: null,
  last_ingested_at: null,
};

describe('assertSourceApproved', () => {
  it('returns the source when approved, licensed and not paused', async () => {
    const { db } = dbReturning(approved);
    const s = await assertSourceApproved(db, 'maharera');
    expect(s).toMatchObject({ id: ID, slug: 'maharera', attribution: 'Source: MahaRERA' });
  });

  it('refuses igr_mh without reading the database, even if a row says approved', async () => {
    const { db, reads } = dbReturning({ ...approved, slug: 'igr_mh' });
    await expect(assertSourceApproved(db, 'igr_mh')).rejects.toMatchObject({ code: 'source_rejected' });
    expect(reads).toHaveLength(0);
  });

  it('refuses unknown slugs without reading the database', async () => {
    const { db, reads } = dbReturning(approved);
    await expect(assertSourceApproved(db, 'something_else')).rejects.toMatchObject({ code: 'unknown_source' });
    await expect(assertSourceApproved(db, 'residex')).rejects.toMatchObject({ code: 'source_rejected' });
    expect(reads).toHaveLength(0);
  });

  it('refuses blocked, empty-licence, undated and paused sources', async () => {
    await expect(assertSourceApproved(dbReturning({ ...approved, status: 'blocked' }).db, 'maharera')).rejects.toMatchObject({
      code: 'source_not_approved',
    });
    await expect(assertSourceApproved(dbReturning({ ...approved, licence: '  ' }).db, 'maharera')).rejects.toMatchObject({
      code: 'source_not_approved',
    });
    await expect(assertSourceApproved(dbReturning({ ...approved, approved_on: null }).db, 'maharera')).rejects.toMatchObject({
      code: 'source_not_approved',
    });
    await expect(
      assertSourceApproved(dbReturning({ ...approved, paused_at: '2026-12-04T00:00:00Z' }).db, 'maharera'),
    ).rejects.toMatchObject({ code: 'source_paused' });
  });

  it('maps missing rows and read errors to fixed codes', async () => {
    await expect(assertSourceApproved(dbReturning(null).db, 'maharera')).rejects.toMatchObject({ code: 'source_not_found' });
    await expect(assertSourceApproved(dbReturning(null, { message: 'secret detail' }).db, 'maharera')).rejects.toMatchObject({
      code: 'rpc_failed',
    });
  });
});

describe('registry', () => {
  it('has exactly maharera, rbi_hpi and osm_boundaries and no igr module', () => {
    expect(Object.keys(registry).sort()).toEqual(['maharera', 'osm_boundaries', 'rbi_hpi']);
    expect(isKnownSourceSlug('igr_mh')).toBe(false);
    expect(isKnownSourceSlug('osm')).toBe(true);
  });
});
