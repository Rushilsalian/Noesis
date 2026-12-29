import Graph from 'graphology';
import { describe, expect, it } from 'vitest';
import { selectDetail } from '../detail-target';
import { applyFilters, createDefaultFilters } from '../filters';
import { listImpactColumns, traceColumnImpact } from '../impact';
import { buildIndex } from '../model';
import { makeGraph } from '../test-utils';
import { fitFactor, nodeSize, sizeDivisor } from './lod';
import { DETAIL_MAX_NODES, MAX_PART_NODES, buildOverviewModel } from './model';
import { MAX_DRAWN_EDGES, showEdgesOf, type OverviewSigmaGraph } from './sigma-graph';

describe('one schema with more objects than detail mode can draw', () => {
  const graph = makeGraph({ tables: 3000, procs: 2500, schemas: 1 });
  const model = buildOverviewModel(graph);

  it('is split into parts that cover every object once', () => {
    expect(model.clusters.length).toBeGreaterThan(5);
    const members = model.clusters.flatMap((c) => [...c.members]).sort((a, b) => a - b);
    expect(members).toEqual(graph.nodes.map((_, i) => i));
    for (const c of model.clusters) {
      expect(c.count).toBeLessThanOrEqual(MAX_PART_NODES);
      expect(c.schemas).toEqual(['s0']);
      expect(c.part).toMatchObject({ schema: 's0', of: model.clusters.length });
    }
    expect(new Set(model.clusters.map((c) => c.key)).size).toBe(model.clusters.length);
  });

  it('opens each part completely', () => {
    const index = buildIndex(graph);
    const filtered = applyFilters(index, createDefaultFilters(index));
    for (const c of model.clusters) {
      const nodeIds = new Set([...c.members].map((i) => graph.nodes[i]!.id));
      const selection = selectDetail(index, filtered, { kind: 'cluster', key: c.key, label: c.label, schemas: c.schemas, nodeIds });
      expect(selection).toEqual({ ids: nodeIds, truncated: false });
    }
  });

  it('stays whole when it fits, or when there is no room for more clusters', () => {
    const small = buildOverviewModel(makeGraph({ tables: DETAIL_MAX_NODES, procs: 0, schemas: 1 }));
    expect(small.clusters.map((c) => [c.count, c.part])).toEqual([[DETAIL_MAX_NODES, undefined]]);
    expect(buildOverviewModel(graph, 3).clusters).toHaveLength(1);
  });
});

describe('dot size', () => {
  it('leaves a gap between neighbours when the whole graph is on screen', () => {
    for (const pitch of [2, 3, 5]) {
      const radius = nodeSize(8) / sizeDivisor(1, fitFactor(pitch));
      expect(2 * radius).toBeLessThan(pitch);
    }
    expect(fitFactor(100)).toBe(1);
  });

  it('grows while zooming in and is limited at the closest zoom', () => {
    const sizes = [1, 0.5, 0.1, 0.05, 0.008].map((ratio) => 3 / sizeDivisor(ratio, 0.4));
    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
    expect(sizes.at(-1)).toBeLessThanOrEqual(12);
  });
});

describe('edges in the overview', () => {
  const sigmaGraph = (ids: readonly string[]): OverviewSigmaGraph => {
    const g: OverviewSigmaGraph = new Graph({ multi: true, type: 'directed' });
    for (const id of ids) g.addNode(id);
    return g;
  };

  it('draws only the edges of the objects on screen, up to a limit', () => {
    const graph = makeGraph({ tables: 10_000, procs: 10_000, schemas: 2 });
    expect(graph.edges.length).toBeGreaterThan(MAX_DRAWN_EDGES);
    const index = buildIndex(graph);
    const g = sigmaGraph(graph.nodes.map((n) => n.id));
    const seen = graph.edges[0]!.to;
    const degree = (index.outEdges.get(seen)?.length ?? 0) + (index.inEdges.get(seen)?.length ?? 0);
    showEdgesOf(g, index, [seen]);
    expect(g.size).toBe(degree);
    showEdgesOf(g, index, index.nodeById.keys());
    expect(g.size).toBeGreaterThanOrEqual(MAX_DRAWN_EDGES);
    expect(g.size).toBeLessThan(MAX_DRAWN_EDGES + 100);
    showEdgesOf(g, index, [seen]);
    expect(g.size).toBe(degree);
  });
});

describe('column impact on a large graph', () => {
  it('answers many questions without rereading every column edge', () => {
    const base = makeGraph({ tables: 2000, procs: 0, schemas: 1 });
    const columnEdges = Array.from({ length: 200_000 }, (_, i) => ({
      fromNode: base.nodes[i % 1999]!.id,
      fromColumn: `c${i % 97}`,
      toNode: base.nodes[(i % 1999) + 1]!.id,
      toColumn: `c${(i + 1) % 97}`,
      kind: 'direct' as const,
    }));
    const graph = { ...base, columnEdges };
    const started = performance.now();
    for (let i = 0; i < 500; i++) {
      const nodeId = base.nodes[i]!.id;
      expect(listImpactColumns(graph, nodeId).length).toBeGreaterThan(0);
      expect(traceColumnImpact(graph, { nodeId, column: 'c1', maxDepth: 2 }).hops.length).toBeGreaterThan(0);
    }
    expect(performance.now() - started).toBeLessThan(5000); // a scan per question takes over 20 s
  });
});
