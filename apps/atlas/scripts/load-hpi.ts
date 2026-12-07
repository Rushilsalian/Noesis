/**
 * Load data/atlas/rbi-hpi/mumbai.csv into noesis_atlas_city_hpi.
 *   pnpm atlas:load-hpi [--source data_gov_in|rbi_hpi] [--fetch] [--dry-run]
 * With `--fetch`, fetches the official data.gov.in Mumbai HPI CSV (GODL) and updates mumbai.csv.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { arg, fail, flag, loadAtlasEnv, repoRoot } from './_shared';

const HEADER = ['city', 'quarter_start', 'index_value', 'base_period', 'published_label'] as const;
const DATA_GOV_IN_HPI_CSV = 'https://data.gov.in/sites/default/files/datafile/housing_price_index_2010-11_100.csv';

function parseDataGovInHpiCsv(csvText: string, cityName: string, rowPrefix: string): string {
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const headerLine = lines[0];
  if (!headerLine) fail('Empty data.gov.in HPI response.');
  const cols = headerLine.split(',').map((c) => c.trim());
  const cityLine = lines.find((l) => l.toLowerCase().startsWith(rowPrefix));
  if (!cityLine) fail(`${cityName} row missing from data.gov.in HPI CSV.`);
  const vals = cityLine.split(',').map((v) => v.trim());

  const out: string[] = [HEADER.join(',')];
  for (let i = 1; i < cols.length; i += 1) {
    const col = cols[i] ?? '';
    const val = vals[i] ?? '';
    const m = /^(\d{2})-(\d{4})$/.exec(col);
    if (!m || !/^\d{1,8}(\.\d{1,2})?$/.test(val)) continue;
    const mm = Number(m[1]);
    const yyyy = Number(m[2]);
    // data.gov.in columns are quarter-end months (06, 09, 12, 03); map to quarter_start (04, 07, 10, 01).
    const qStartMonth: Record<number, string> = { 3: '01', 6: '04', 9: '07', 12: '10' };
    const startM = qStartMonth[mm];
    if (!startM) continue;
    const fyStart = mm === 3 ? yyyy - 1 : yyyy;
    const qNum = mm === 6 ? 1 : mm === 9 ? 2 : mm === 12 ? 3 : 4;
    const label = `Q${String(qNum)}:${String(fyStart)}-${String((fyStart + 1) % 100).padStart(2, '0')}`;
    out.push(`${cityName},${String(yyyy)}-${startM}-01,${val},2010-11=100,${label}`);
  }
  return `${out.join('\n')}\n`;
}

async function main(): Promise<void> {
  const sourceSlug = arg('source') ?? 'data_gov_in';
  if (sourceSlug !== 'data_gov_in' && sourceSlug !== 'rbi_hpi') {
    fail('Usage: atlas:load-hpi [--source data_gov_in|rbi_hpi] [--city mumbai|bengaluru|all] [--fetch] [--dry-run]');
  }
  const cityArg = (arg('city') ?? 'all').toLowerCase();
  if (cityArg !== 'mumbai' && cityArg !== 'bengaluru' && cityArg !== 'all') {
    fail('Usage: --city mumbai|bengaluru|all');
  }
  const targets = [
    ...(cityArg === 'mumbai' || cityArg === 'all' ? [{ name: 'Mumbai', prefix: 'mumbai,', file: 'mumbai.csv' }] : []),
    ...(cityArg === 'bengaluru' || cityArg === 'all' ? [{ name: 'Bengaluru', prefix: 'bangalore,', file: 'bengaluru.csv' }] : []),
  ];

  if (flag('fetch')) {
    const res = await fetch(DATA_GOV_IN_HPI_CSV, { headers: { 'user-agent': 'NoesisAtlasBuild/0.1' } });
    if (!res.ok) fail(`Could not fetch data.gov.in HPI CSV (${String(res.status)}).`);
    const csvText = await res.text();
    for (const t of targets) {
      const generated = parseDataGovInHpiCsv(csvText, t.name, t.prefix);
      writeFileSync(join(repoRoot(), 'data', 'atlas', 'rbi-hpi', t.file), generated, 'utf8');
      console.log(`fetched ${t.name} HPI series from data.gov.in (GODL)`);
    }
  }

  const { parseCsvObjects } = await import('../lib/ingest/csv');
  const rows: Record<string, string>[] = [];
  const seen = new Set<string>();
  for (const t of targets) {
    const text = readFileSync(join(repoRoot(), 'data', 'atlas', 'rbi-hpi', t.file), 'utf8');
    const parsed = parseCsvObjects(text, HEADER);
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
  await assertSourceApproved(db, sourceSlug);
  const n = await withManualRun(db, sourceSlug, async (runId) => {
    const c = await upsertHpi(db, runId, rows);
    return { result: c, counts: { rowsSeen: c, rowsUpdated: c } };
  });
  console.log(`hpi rows upserted (${sourceSlug}): ${n}`);
}

main().catch((err: unknown) => {
  console.error(`load-hpi failed: ${err instanceof Error ? err.name : 'error'}${err instanceof Error && err.message.length <= 60 ? ` (${err.message})` : ''}`);
  process.exit(1);
});
