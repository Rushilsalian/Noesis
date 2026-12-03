/**
 * Load data/atlas/micromarkets/mmr-v1.geojson into the database.
 *   pnpm atlas:load-boundaries [--dry-run] [--file <path>] [--version 1]
 * Order: validate locally -> assert osm source approved -> noesis_atlas_upsert_micromarkets
 * (one transaction; rejects invalid/overlapping) -> locality aliases -> assign_micromarkets.
 * --dry-run validates the files and prints counts only; it touches no database.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { arg, fail, flag, loadAtlasEnv, repoRoot } from './_shared';

const DEFAULT_FILE = ['data', 'atlas', 'micromarkets', 'mmr-v1.geojson'] as const;
const ALIAS_FILE = ['data', 'atlas', 'micromarkets', 'locality-aliases.csv'] as const;
const ALIAS_HEADER = ['kind', 'district', 'taluka', 'name', 'slug'] as const;
const MIN_COUNT = 30;

async function main(): Promise<void> {
  const root = repoRoot();
  const file = arg('file') ?? join(root, ...DEFAULT_FILE);
  const version = Number(arg('version') ?? '1');
  if (!Number.isInteger(version) || version < 1) fail('Invalid --version.');

  const { validateBoundaries, BoundaryFile } = await import('../lib/ingest/geojson-check');
  const { parseCsvObjects } = await import('../lib/ingest/csv');

  const parsedJson: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const report = validateBoundaries(parsedJson, { minCount: MIN_COUNT });
  if (report.errors.length > 0) {
    for (const e of report.errors.slice(0, 20)) console.error(`invalid: ${e}`);
    fail(`Boundary validation failed (${report.errors.length} problem(s)); nothing loaded.`);
  }
  const boundaries = BoundaryFile.parse(parsedJson);
  const slugs = new Set(boundaries.features.map((f) => f.properties.slug));

  const aliases = parseCsvObjects(readFileSync(join(root, ...ALIAS_FILE), 'utf8'), ALIAS_HEADER);
  for (const a of aliases) {
    if (!slugs.has(a.slug)) fail(`Alias refers to an unknown slug (line for kind ${a.kind}); nothing loaded.`);
    if (a.kind !== 'locality' && a.kind !== 'village' && a.kind !== 'pincode') fail('Alias has an invalid kind.');
    if (!a.district || !a.name) fail('Alias has an empty district or name.');
  }
  console.log(`validated: ${report.count} micro-markets, ${aliases.length} alias rows`);
  if (flag('dry-run')) {
    console.log('dry run: no database access');
    return;
  }

  loadAtlasEnv();
  const { createIngestDb, upsertMicromarkets, assignMicromarkets, normText, withManualRun } = await import('../lib/ingest/db');
  const { assertSourceApproved } = await import('../lib/ingest/guard');
  const db = createIngestDb();

  await assertSourceApproved(db, 'osm');
  const loaded = await withManualRun(db, 'osm', async (runId) => {
    const n = await upsertMicromarkets(db, runId, version, boundaries.features);
    return { result: n, rows: n };
  });
  console.log(`micro-markets upserted: ${loaded}`);

  // Aliases: names normalised by the database function (single source of truth).
  const idBySlug = new Map<string, string>();
  const { data, error } = await db.from('noesis_atlas_micromarkets').select('id, slug').eq('city', 'MMR');
  if (error || !Array.isArray(data)) fail('Could not read micro-market ids.');
  for (const r of data as { id: string; slug: string }[]) idBySlug.set(r.slug, r.id);

  const normCache = new Map<string, string>();
  const norm = async (t: string): Promise<string> => {
    const hit = normCache.get(t);
    if (hit !== undefined) return hit;
    const v = await normText(db, t);
    normCache.set(t, v);
    return v;
  };
  const rows: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  for (const a of aliases) {
    const mm = idBySlug.get(a.slug);
    if (!mm) fail('Alias slug not present in the database after load.');
    const row = {
      micromarket_id: mm,
      kind: a.kind,
      district_norm: await norm(a.district),
      taluka_norm: a.taluka ? await norm(a.taluka) : '',
      name_norm: await norm(a.name),
      note: 'locality-aliases.csv v' + String(version),
    };
    const key = [row.micromarket_id, row.kind, row.district_norm, row.taluka_norm, row.name_norm].join('|');
    if (seen.has(key) || !row.name_norm) continue;
    seen.add(key);
    rows.push(row);
  }
  // Replace the CSV-managed rows so the file stays the single source of truth.
  const del = await db.from('noesis_atlas_locality_aliases').delete().like('note', 'locality-aliases.csv%');
  if (del.error) fail('Could not clear previous alias rows.');
  for (let i = 0; i < rows.length; i += 200) {
    const ins = await db.from('noesis_atlas_locality_aliases').insert(rows.slice(i, i + 200));
    if (ins.error) fail('Alias insert failed.');
  }
  console.log(`aliases inserted: ${rows.length}`);

  const mahar = await db.from('noesis_atlas_sources').select('id').eq('slug', 'maharera').maybeSingle();
  const mid = (mahar.data as { id?: string } | null)?.id;
  if (mid) {
    const out = await assignMicromarkets(db, mid, false);
    console.log(`projects reassigned: matched=${out.matched} unmatched=${out.unmatched} ambiguous=${out.ambiguous}`);
  }
}

main().catch((err: unknown) => {
  // Fixed text only: error messages could echo server text.
  console.error(`load-boundaries failed: ${err instanceof Error ? err.name : 'error'}${err instanceof Error && err.message.length <= 60 ? ` (${err.message})` : ''}`);
  process.exit(1);
});
