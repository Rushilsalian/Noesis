// Generates the lineage JSON Schemas (graph v1, diff v1, unused v1, catalog v2 to v4; deterministic) into both committed locations.
// Needs Node >= 24 (native TypeScript type stripping): pnpm -F @noesis/shared gen:lineage-schema
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { z } from 'zod';

// Sources use extensionless relative imports (bundler resolution); teach Node to find the .ts file.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && context.parentURL && !/\.[a-z]+$/.test(specifier)) {
      const candidate = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(candidate))) return nextResolve(candidate.href, context);
    }
    return nextResolve(specifier, context);
  },
});
const { LineageGraph } = await import('../src/lineage.ts');
const { LineageDiff } = await import('../src/lineage-diff.ts');
const { LineageUnusedReport } = await import('../src/lineage-unused.ts');
const { CatalogSnapshotV2, CatalogSnapshotV3, CatalogSnapshotV4 } = await import('../src/lineage-catalog.ts');

const here = dirname(fileURLToPath(import.meta.url));
const sharedDir = resolve(here, '../schema');
const cliDir = resolve(here, '../../../tools/lineage-cli/src/noesis_lineage/schema');
const outputs = [
  ['lineage-graph.v1.schema.json', LineageGraph],
  ['lineage-diff.v1.schema.json', LineageDiff],
  ['lineage-unused.v1.schema.json', LineageUnusedReport],
  ['lineage-catalog.v2.schema.json', CatalogSnapshotV2],
  ['lineage-catalog.v3.schema.json', CatalogSnapshotV3],
  ['lineage-catalog.v4.schema.json', CatalogSnapshotV4],
];

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, sortKeys(value[k])]),
    );
  }
  return value;
}

let written = 0;
for (const [file, zodSchema] of outputs) {
  const schema = z.toJSONSchema(zodSchema, { target: 'draft-2020-12' });
  const json = JSON.stringify(sortKeys(schema), null, 2) + '\n';
  for (const dir of [sharedDir, cliDir]) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(resolve(dir, file), json);
    written += 1;
  }
}
console.log(`wrote ${written} files`);
