import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { COLUMN_HOPS } from './column-trace-data';

const { columnEdges } = JSON.parse(
  readFileSync(join(__dirname, '../../../../tools/lineage-cli/tests/fixtures/expected/lineage.json'), 'utf8'),
) as { columnEdges: { fromNode: string; fromColumn: string; toNode: string; toColumn: string; expression?: string }[] };

const split = (path: string) => {
  const [schema, object, column] = path.split('.') as [string, string, string];
  return { node: `[${schema.toLowerCase()}].[${object.toLowerCase()}]`, column };
};

it('only shows column edges that exist in the sample scan', () => {
  for (const hop of COLUMN_HOPS) {
    const from = split(hop.from);
    const to = split(hop.to);
    expect(columnEdges).toContainEqual(
      expect.objectContaining({
        fromNode: from.node,
        fromColumn: from.column,
        toNode: to.node,
        toColumn: to.column,
        expression: hop.expression,
      }),
    );
  }
});
