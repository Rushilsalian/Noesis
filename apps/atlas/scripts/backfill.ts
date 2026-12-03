/**
 * Local MahaRERA backfill.
 *   pnpm atlas:backfill --source maharera [--since 2024-01-01]
 * Same module, rate and cursor as cron; resumes from the last run's cursor; writes
 * .cache/atlas/unmatched.csv (counts per locality) after a run. The fetcher is DISABLED until
 * MahaRERA access is confirmed: this script then stops cleanly with `source_access_not_confirmed`
 * before beginning a run, so nothing is requested and the source is not paused.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { IngestDb } from '../lib/ingest/db';
import { arg, fail, loadAtlasEnv, repoRoot } from './_shared';

const DEFAULT_SINCE = '2024-01-01';
const BACKFILL_BUDGET_MS = 6 * 60 * 60 * 1000;
const BACKFILL_MAX_REQUESTS = 100_000;

async function main(): Promise<void> {
  const source = arg('source');
  const since = arg('since') ?? DEFAULT_SINCE;
  if (source !== 'maharera') fail('Usage: atlas:backfill --source maharera [--since YYYY-MM-DD]');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) fail('--since must be YYYY-MM-DD.');

  loadAtlasEnv();
  const { createIngestDb } = await import('../lib/ingest/db');
  const { assertSourceApproved } = await import('../lib/ingest/guard');
  const { assertAccessConfirmed, assertAccessFlag } = await import('../lib/ingest/maharera');
  const { IngestError } = await import('../lib/ingest/errors');
  try {
    assertAccessFlag(); // stop first, before any database or network access, while disabled
    const db = createIngestDb();
    const src = await assertSourceApproved(db, 'maharera');
    assertAccessConfirmed(src); // throws source_access_not_confirmed while disabled
    const { createPoliteFetcher, MAHARERA_HOSTS } = await import('../lib/ingest/http');
    const { resumeCursor } = await import('../lib/ingest/cursor');
    const { runMaharera } = await import('../lib/ingest/runner');

    const last = await db
      .from('noesis_atlas_ingest_runs')
      .select('cursor, status')
      .eq('source_id', src.id)
      .order('started_at', { ascending: false })
      .limit(1);
    const lastRows = (last.data ?? []) as { cursor: unknown }[];
    const startCursor = resumeCursor({ previous: lastRows[0]?.cursor ?? null, since });

    const fetcher = createPoliteFetcher({ allowedHosts: MAHARERA_HOSTS, maxRequests: BACKFILL_MAX_REQUESTS });
    const result = await runMaharera({
      db,
      source: src,
      trigger: 'backfill',
      startCursor,
      fetchContext: { source: src, fetcher },
      budgetMs: BACKFILL_BUDGET_MS,
      onBatch: (c) => console.log(`seen=${c.rowsSeen} inserted=${c.rowsInserted} updated=${c.rowsUpdated} unchanged=${c.rowsUnchanged} rejected=${c.rowsRejected}`),
    });
    console.log(`run ${result.runId}: ${result.status}${result.errorCode ? ` (${result.errorCode})` : ''}`);
    await writeUnmatched(db, src.id);
  } catch (err) {
    if (err instanceof IngestError) {
      console.error(`backfill stopped: ${err.code}`);
      process.exit(err.blocking ? 3 : 1);
    }
    throw err;
  }
}

async function writeUnmatched(db: IngestDb, sourceId: string): Promise<void> {
  const { toCsv } = await import('../lib/ingest/csv');
  const counts = new Map<string, number>();
  const page = 1000;
  for (let from = 0; ; from += page) {
    const r = await db
      .from('noesis_atlas_projects')
      .select('district, taluka, village, locality, match_method')
      .eq('source_id', sourceId)
      .is('micromarket_id', null)
      .range(from, from + page - 1);
    if (r.error) fail('Could not read unmatched projects.');
    const rows = (r.data ?? []) as { district: string | null; taluka: string | null; village: string | null; locality: string | null; match_method: string }[];
    for (const x of rows) {
      const key = [x.match_method, x.district ?? '', x.taluka ?? '', x.village ?? '', x.locality ?? ''].join('\u0000');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    if (rows.length < page) break;
  }
  const out = [...counts.entries()]
    .map(([k, n]) => [...k.split('\u0000'), n] as [string, string, string, string, string, number])
    .sort((a, b) => b[5] - a[5]);
  const dir = join(repoRoot(), '.cache', 'atlas');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'unmatched.csv'), toCsv([['match_method', 'district', 'taluka', 'village', 'locality', 'projects'], ...out]));
  console.log(`unmatched report: ${out.length} locality groups -> .cache/atlas/unmatched.csv`);
}

main().catch((err: unknown) => {
  console.error(`backfill failed: ${err instanceof Error ? err.name : 'error'}`);
  process.exit(1);
});
