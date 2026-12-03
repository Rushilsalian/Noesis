/**
 * Load data/atlas/rbi-hpi/mumbai.csv (values exactly as published by RBI) into noesis_atlas_city_hpi.
 *   pnpm atlas:load-hpi [--dry-run]
 * An empty CSV (header only) is not an error: it prints "0 rows" and exits 0.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fail, flag, loadAtlasEnv, repoRoot } from './_shared';

const HEADER = ['city', 'quarter_start', 'index_value', 'base_period', 'published_label'] as const;

async function main(): Promise<void> {
  const { parseCsvObjects } = await import('../lib/ingest/csv');
  const text = readFileSync(join(repoRoot(), 'data', 'atlas', 'rbi-hpi', 'mumbai.csv'), 'utf8');
  const parsed = parseCsvObjects(text, HEADER);

  const rows: Record<string, string>[] = [];
  const seen = new Set<string>();
  for (const r of parsed) {
    const q = /^(\d{4})-(01|04|07|10)-01$/.exec(r.quarter_start ?? '');
    if (!q) fail('A quarter_start is not the first day of a calendar quarter (YYYY-01|04|07|10-01).');
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(r.index_value ?? '')) fail('An index_value is not a plain number with at most 2 decimals.');
    if (!r.city || !r.base_period || !r.published_label) fail('A row has an empty city, base_period or published_label.');
    const key = `${r.city}|${r.quarter_start}`;
    if (seen.has(key)) fail('Duplicate (city, quarter_start) row.');
    seen.add(key);
    rows.push(r);
  }
  console.log(`validated: ${rows.length} rows`);
  if (rows.length === 0 || flag('dry-run')) {
    console.log(rows.length === 0 ? '0 rows: nothing to load' : 'dry run: no database access');
    return;
  }

  loadAtlasEnv();
  const { createIngestDb, upsertHpi, withManualRun } = await import('../lib/ingest/db');
  const { assertSourceApproved } = await import('../lib/ingest/guard');
  const db = createIngestDb();
  await assertSourceApproved(db, 'rbi_hpi');
  const n = await withManualRun(db, 'rbi_hpi', async (runId) => {
    const c = await upsertHpi(db, runId, rows);
    // The RPC reports one upsert count (insert/update not split): recorded as updated.
    return { result: c, counts: { rowsSeen: c, rowsUpdated: c } };
  });
  console.log(`hpi rows upserted: ${n}`);
}

main().catch((err: unknown) => {
  console.error(`load-hpi failed: ${err instanceof Error ? err.name : 'error'}${err instanceof Error && err.message.length <= 60 ? ` (${err.message})` : ''}`);
  process.exit(1);
});
