/**
 * Load data/atlas/micromarkets/mmr-v1.geojson into the database.
 *   pnpm atlas:load-boundaries [--dry-run] [--file <path>] [--version 1]
 * Order: validate locally -> assert osm source approved -> noesis_atlas_upsert_micromarkets
 * (one transaction; rejects invalid/overlapping) -> noesis_atlas_replace_aliases (one
 * transaction; both steps in the same running osm run) -> assign_micromarkets.
 * --dry-run validates the files and prints counts only; it touches no database.
 */
import type { AtlasCity } from '@noesis/shared';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { arg, fail, flag, loadAtlasEnv, repoRoot } from './_shared';

const ALIAS_HEADER = ['kind', 'district', 'taluka', 'name', 'slug'] as const;
const CITY_CONFIG: Record<AtlasCity, { file: string; aliasFile: string; notePrefix: string; minCount: number }> = {
  MMR: {
    file: 'mmr-v1.geojson',
    aliasFile: 'locality-aliases.csv',
    notePrefix: 'locality-aliases.csv v',
    minCount: 30,
  },
  BLR: {
    file: 'blr-v1.geojson',
    aliasFile: 'blr-locality-aliases.csv',
    notePrefix: 'blr-locality-aliases.csv v',
    minCount: 12,
  },
};

async function main(): Promise<void> {
  const root = repoRoot();
  const cityArg = (arg('city') ?? 'MMR').toUpperCase();
  if (cityArg !== 'MMR' && cityArg !== 'BLR') fail('Usage: --city MMR|BLR');
  const city: AtlasCity = cityArg;
  const cfg = CITY_CONFIG[city];
  const file = arg('file') ?? join(root, 'data', 'atlas', 'micromarkets', cfg.file);
  const version = Number(arg('version') ?? '1');
  if (!Number.isInteger(version) || version < 1) fail('Invalid --version.');

  const { validateBoundaries, BoundaryFile } = await import('../lib/ingest/geojson-check');
  const { parseCsvObjects } = await import('../lib/ingest/csv');

  const parsedJson: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const report = validateBoundaries(parsedJson, { minCount: cfg.minCount, city });
  if (report.errors.length > 0) {
    for (const e of report.errors.slice(0, 20)) console.error(`invalid: ${e}`);
    fail(`Boundary validation failed (${report.errors.length} problem(s)); nothing loaded.`);
  }
  const boundaries = BoundaryFile.parse(parsedJson);
  const slugs = new Set(boundaries.features.map((f) => f.properties.slug));

  const aliases = parseCsvObjects(readFileSync(join(root, 'data', 'atlas', 'micromarkets', cfg.aliasFile), 'utf8'), ALIAS_HEADER);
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
  const note = cfg.notePrefix + String(version);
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
    const upserted = await upsertMicromarkets(db, runId, version, boundaries.features, city);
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

  const osmSrc = await db.from('noesis_atlas_sources').select('id').eq('slug', 'osm').maybeSingle();
  const oid = osmSrc.data?.id;
  if (oid) {
    const out = await assignMicromarkets(db, oid, false);
    console.log(`features reassigned: matched=${out.matched} unmatched=${out.unmatched} ambiguous=${out.ambiguous}`);
  }
}

main().catch((err: unknown) => {
  // Fixed text only: error messages could echo server text.
  console.error(`load-boundaries failed: ${err instanceof Error ? err.name : 'error'}${err instanceof Error && err.message.length <= 60 ? ` (${err.message})` : ''}`);
  process.exit(1);
});
