/**
 * Load data/atlas/micromarkets/mmr-v1.geojson into the database.
 *   pnpm atlas:load-boundaries [--dry-run] [--file <path>] [--version 1]
 * Order: validate locally -> assert osm source approved -> noesis_atlas_upsert_micromarkets
 * (one transaction; rejects invalid/overlapping) -> noesis_atlas_replace_aliases (one
 * transaction; both steps in the same running osm run) -> assign_micromarkets.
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
  const { createIngestDb, upsertMicromarkets, replaceAliases, assignMicromarkets, withManualRun } = await import('../lib/ingest/db');
  const { assertSourceApproved } = await import('../lib/ingest/guard');
  const db = createIngestDb();

  await assertSourceApproved(db, 'osm');
  const note = 'locality-aliases.csv v' + String(version);
  const aliasRows = aliases.map((a) => ({
    kind: a.kind,
    district: a.district,
    taluka: a.taluka ?? '',
    name: a.name,
    slug: a.slug,
  }));
  // One osm run covers both steps. Names are normalised by the database function (single
  // source of truth); the CSV-managed alias rows are replaced in one transaction.
  const loaded = await withManualRun(db, 'osm', async (runId) => {
    const upserted = await upsertMicromarkets(db, runId, version, boundaries.features);
    const al = await replaceAliases(db, runId, note, aliasRows);
    return {
      result: { upserted, aliases: al },
      // The micro-market RPC reports one upsert count (insert/update not split): recorded as
      // updated. Aliases are delete + insert, so every returned row is a fresh insert.
      counts: { rowsSeen: upserted + aliasRows.length, rowsUpdated: upserted, rowsInserted: al.inserted },
    };
  });
  console.log(`micro-markets upserted: ${loaded.upserted}`);
  console.log(`aliases replaced: deleted=${loaded.aliases.deleted} inserted=${loaded.aliases.inserted}`);

  const mahar = await db.from('noesis_atlas_sources').select('id').eq('slug', 'maharera').maybeSingle();
  const mid = mahar.data?.id;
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
