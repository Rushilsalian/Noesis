/**
 * Local OpenStreetMap MMR backfill.
 *   pnpm atlas:backfill [--source osm] [--file <pbf-path>] [--force-extract]
 * Reads Geofabrik's public ODbL extract (.cache/atlas/osm/western-zone-latest.osm.pbf,
 * downloading it if missing), extracts MMR features into NDJSON, normalises allow-listed fields,
 * and upserts in batches of <= 500 under an `osm` run. Zero RERA dependency.
 */
import { createReadStream, createWriteStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { IngestDb } from '../lib/ingest/db';
import { arg, fail, flag, loadAtlasEnv, repoRoot } from './_shared';

async function ensurePbf(pbfPath: string, pbfUrl: string): Promise<void> {
  if (existsSync(pbfPath)) return;
  mkdirSync(join(pbfPath, '..'), { recursive: true });
  console.log(`downloading OSM extract from ${pbfUrl}...`);
  const res = await fetch(pbfUrl, { headers: { 'user-agent': 'NoesisAtlasBuild/0.1' } });
  if (!res.ok || !res.body) fail(`Failed to download OSM extract (${String(res.status)}).`);
  await pipeline(Readable.fromWeb(res.body as unknown as import('node:stream/web').ReadableStream), createWriteStream(pbfPath));
}

function ensureNdjson(pbfPath: string, ndjsonPath: string, force: boolean): void {
  const needsExtract =
    force || !existsSync(ndjsonPath) || statSync(ndjsonPath).mtimeMs < statSync(pbfPath).mtimeMs;
  if (!needsExtract) return;
  const extractor = join(repoRoot(), 'apps', 'atlas', 'scripts', 'extract_osm_mmr.py');
  console.log('extracting MMR features with osmium...');
  execFileSync('uv', ['run', '--with', 'osmium', 'python', extractor, pbfPath, ndjsonPath], {
    cwd: repoRoot(),
    stdio: 'inherit',
  });
}

async function* streamNdjsonBatches(path: string, batchSize = 500): AsyncIterable<unknown[]> {
  const rl = createInterface({ input: createReadStream(path, 'utf8'), crlfDelay: Infinity });
  let batch: unknown[] = [];
  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    batch.push(JSON.parse(trimmed) as unknown);
    if (batch.length >= batchSize) {
      yield batch;
      batch = [];
    }
  }
  if (batch.length > 0) yield batch;
}

async function main(): Promise<void> {
  const source = arg('source') ?? 'osm';
  if (source !== 'osm') fail('Usage: atlas:backfill [--source osm] [--file <pbf-path>] [--force-extract]');

  loadAtlasEnv();
  const { createIngestDb } = await import('../lib/ingest/db');
  const { assertSourceApproved } = await import('../lib/ingest/guard');
  const { GEOFABRIK_PBF_URL } = await import('../lib/ingest/osm-features');
  const { runOsmFeatureBatches } = await import('../lib/ingest/osm-runner');
  const { IngestError } = await import('../lib/ingest/errors');

  const cacheDir = join(repoRoot(), '.cache', 'atlas', 'osm');
  const pbfPath = arg('file') ?? join(cacheDir, 'western-zone-latest.osm.pbf');
  const ndjsonPath = join(cacheDir, 'mmr-features.ndjson');

  try {
    const db = createIngestDb();
    const src = await assertSourceApproved(db, 'osm');
    await ensurePbf(pbfPath, GEOFABRIK_PBF_URL);
    ensureNdjson(pbfPath, ndjsonPath, flag('force-extract'));

    const result = await runOsmFeatureBatches({
      db,
      source: src,
      trigger: 'backfill',
      batches: streamNdjsonBatches(ndjsonPath, 500),
      onBatch: (c) =>
        console.log(
          `seen=${c.rowsSeen} inserted=${c.rowsInserted} updated=${c.rowsUpdated} unchanged=${c.rowsUnchanged} rejected=${c.rowsRejected} unmatched=${c.rowsUnmatched}`,
        ),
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
    if (r.error) fail('Could not read unmatched features.');
    const rows = r.data ?? [];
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
  writeFileSync(join(dir, 'unmatched.csv'), toCsv([['match_method', 'district', 'taluka', 'village', 'locality', 'features'], ...out]));
  console.log(`unmatched report: ${out.length} locality groups -> .cache/atlas/unmatched.csv`);
}

main().catch((err: unknown) => {
  console.error(`backfill failed: ${err instanceof Error ? err.name : 'error'}`);
  process.exit(1);
});
