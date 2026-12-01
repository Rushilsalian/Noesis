// Generates the lineage graph v1 JSON Schema (deterministic) into both committed locations.
// Needs Node >= 24 (native TypeScript type stripping): pnpm -F @noesis/shared gen:lineage-schema
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { LineageGraph } from '../src/lineage.ts';

const here = dirname(fileURLToPath(import.meta.url));
const targets = [
  resolve(here, '../schema/lineage-graph.v1.schema.json'),
  resolve(here, '../../../tools/lineage-cli/src/noesis_lineage/schema/lineage-graph.v1.schema.json'),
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

const schema = z.toJSONSchema(LineageGraph, { target: 'draft-2020-12' });
const json = JSON.stringify(sortKeys(schema), null, 2) + '\n';
for (const t of targets) {
  mkdirSync(dirname(t), { recursive: true });
  writeFileSync(t, json);
}
console.log(`wrote ${targets.length} files`);
