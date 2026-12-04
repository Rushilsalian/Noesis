import 'server-only';
import { z } from 'zod';
import type { IngestDb } from './db';
import { IngestError } from './errors';
import { isKnownSourceSlug } from './registry';
import type { ApprovedSource } from './types';

/**
 * Sources that must never be ingested whatever the database says (spec §2 "Rejected" and the
 * blocked IGR source). Defence in depth: the DB trigger and ingest_begin are the other layers.
 */
const NEVER_INGEST: ReadonlySet<string> = new Set([
  'igr_mh',
  'maharera',
  'residex',
  '99acres',
  'magicbricks',
  'housing',
  'askrera',
]);

const SourceRow = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  status: z.string(),
  licence: z.string().nullable(),
  attribution: z.string().nullable(),
  approval_note: z.string().nullable(),
  approved_on: z.string().nullable(),
  paused_at: z.string().nullable(),
  last_ingested_at: z.string().nullable(),
});

/**
 * Every entry point (cron, backfill, loaders) calls this before any fetch or write.
 * Throws `IngestError` unless the source is registered, `approved`, has a non-empty licence and
 * an approval date, and is not paused.
 */
export async function assertSourceApproved(db: IngestDb, slug: string): Promise<ApprovedSource> {
  if (NEVER_INGEST.has(slug)) throw new IngestError('source_rejected');
  if (!isKnownSourceSlug(slug)) throw new IngestError('unknown_source');

  const { data, error } = await db
    .from('noesis_atlas_sources')
    .select('id, slug, name, status, licence, attribution, approval_note, approved_on, paused_at, last_ingested_at')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw new IngestError('rpc_failed');
  if (data === null || data === undefined) throw new IngestError('source_not_found');

  const parsed = SourceRow.safeParse(data);
  if (!parsed.success) throw new IngestError('rpc_bad_response');
  const row = parsed.data;

  if (row.slug !== slug) throw new IngestError('rpc_bad_response');
  if (row.status !== 'approved') throw new IngestError('source_not_approved');
  if (!row.licence || row.licence.trim().length === 0) throw new IngestError('source_not_approved');
  if (!row.approved_on) throw new IngestError('source_not_approved');
  if (row.paused_at !== null) throw new IngestError('source_paused');

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    licence: row.licence,
    attribution: row.attribution ?? '',
    approvalNote: row.approval_note,
    approvedOn: row.approved_on,
    lastIngestedAt: row.last_ingested_at,
  };
}
