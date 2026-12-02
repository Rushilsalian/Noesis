import { describe, expect, it } from 'vitest';
import { computeView } from './clustering';
import { applyFilters, createDefaultFilters } from './filters';
import { buildIndex } from './model';
import { formatStats } from './stats';
import { makeGraph } from './test-utils';

describe('formatStats', () => {
  it('uses the full graph totals when filters hide objects', () => {
    const graph = makeGraph({ tables: 30, procs: 10, schemas: 3 });
    const index = buildIndex(graph);
    const base = createDefaultFilters(index);
    const filters = { ...base, nodeTypes: new Set(base.nodeTypes) };
    filters.nodeTypes = new Set([...base.nodeTypes].filter((t) => t !== 'procedure'));
    const view = computeView(index, applyFilters(index, filters), {
      toggles: new Map(),
      focus: null,
      anchorId: null,
      progressiveHops: 1,
    });
    const text = formatStats(view, graph.nodes.length, graph.edges.length);
    expect(text).toContain('30 of 40 objects shown');
    expect(text).toContain(`of ${graph.edges.length} edges`);
  });

  it('reports everything when nothing is filtered', () => {
    const graph = makeGraph({ tables: 30, procs: 10, schemas: 3 });
    const index = buildIndex(graph);
    const view = computeView(index, applyFilters(index, createDefaultFilters(index)), {
      toggles: new Map(),
      focus: null,
      anchorId: null,
      progressiveHops: 1,
    });
    expect(formatStats(view, 40, graph.edges.length)).toBe(
      `40 of 40 objects shown, ${graph.edges.length} of ${graph.edges.length} edges`,
    );
  });
});
