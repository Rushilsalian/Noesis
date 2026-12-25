import { describe, expect, it } from 'vitest';
import type { LineageEdge, LineageGraph, LineageNode } from '@noesis/shared';
import { makeGraph } from '../test-utils';
import {
  MAX_OVERVIEW_CLUSTERS,
  OTHER_CLUSTER_KEY,
  buildClusterEdges,
  buildOverviewModel,
  clusterBoxSide,
  clusterEdgePairs,
  clusterRadius,
  discsFromBoxes,
  seedPositions,
  toWorld,
} from './model';

function withSchemas(count: number): LineageGraph {
  const base = makeGraph({ tables: 0, procs: 0, schemas: 1 });
  const nodes: LineageNode[] = [];
  for (let s = 0; s < count; s++) {
    // schema s has (count - s) nodes, so sizes are strictly decreasing
    for (let i = 0; i < count - s; i++) {
      nodes.push({ id: `[sc${s}].[t${i}]`, type: 'table', schema: `sc${s}`, name: `t${i}` });
    }
  }
  return { ...base, nodes, edges: [] };
}

describe('buildOverviewModel', () => {
  it('groups nodes by schema, biggest first, and every node belongs to exactly one cluster', () => {
    const graph = makeGraph({ tables: 40, procs: 20, schemas: 4 });
    const model = buildOverviewModel(graph);
    expect(model.clusters).toHaveLength(4);
    expect(model.clusters.reduce((n, c) => n + c.count, 0)).toBe(graph.nodes.length);
    const counts = model.clusters.map((c) => c.count);
    expect([...counts].sort((a, b) => b - a)).toEqual(counts);
    const seen = new Set<number>();
    for (const cluster of model.clusters) for (const m of cluster.members) seen.add(m);
    expect(seen.size).toBe(graph.nodes.length);
    for (const [i, cluster] of model.clusters.entries()) {
      for (const m of cluster.members) expect(model.clusterOfNode[m]).toBe(i);
    }
  });

  it('caps the cluster count by merging the smallest schemas into one other-cluster', () => {
    const graph = withSchemas(8);
    const model = buildOverviewModel(graph, 5);
    expect(model.clusters).toHaveLength(5);
    const other = model.clusters.at(-1);
    expect(other?.key).toBe(OTHER_CLUSTER_KEY);
    expect(other?.schemas).toEqual(['sc4', 'sc5', 'sc6', 'sc7']);
    expect(other?.count).toBe(4 + 3 + 2 + 1);
    expect(model.clusters.reduce((n, c) => n + c.count, 0)).toBe(graph.nodes.length);
  });

  it('does not merge when the schema count equals the cap', () => {
    const model = buildOverviewModel(withSchemas(5), 5);
    expect(model.clusters.map((c) => c.key)).not.toContain(OTHER_CLUSTER_KEY);
  });

  it('defaults to the 500 cluster cap', () => {
    expect(MAX_OVERVIEW_CLUSTERS).toBe(500);
    const model = buildOverviewModel(withSchemas(520));
    expect(model.clusters).toHaveLength(500);
    expect(model.clusters.at(-1)?.key).toBe(OTHER_CLUSTER_KEY);
    expect(model.clusters.at(-1)?.schemas).toHaveLength(21);
  });

  it('orders members by type then name and counts parse statuses', () => {
    const graph = makeGraph({ tables: 4, procs: 5, schemas: 1 });
    const model = buildOverviewModel(graph);
    const cluster = model.clusters[0];
    const types = [...(cluster?.members ?? [])].map((m) => graph.nodes[m]?.type);
    expect(types.indexOf('procedure')).toBeGreaterThan(types.lastIndexOf('table'));
    expect(cluster?.statusCounts.ok).toBe(4);
    expect(cluster?.statusCounts.partial).toBe(1);
  });
});

describe('cluster edges and pairs', () => {
  function graphWithEdges(): LineageGraph {
    const nodes: LineageNode[] = [
      { id: '[a].[x]', type: 'table', schema: 'a', name: 'x' },
      { id: '[a].[y]', type: 'table', schema: 'a', name: 'y' },
      { id: '[b].[z]', type: 'table', schema: 'b', name: 'z' },
    ];
    const edge = (id: string, from: string, to: string): LineageEdge => ({ id, from, to, kind: 'fk', source: 'catalog' });
    return {
      ...makeGraph({ tables: 0, procs: 0, schemas: 1 }),
      nodes,
      edges: [edge('1', '[a].[x]', '[a].[y]'), edge('2', '[a].[x]', '[b].[z]'), edge('3', '[a].[y]', '[b].[z]')],
    };
  }

  it('merges cross-cluster edges per pair and drops in-cluster ones', () => {
    const graph = graphWithEdges();
    const model = buildOverviewModel(graph);
    expect(buildClusterEdges(graph, model)).toEqual([{ source: 'a', target: 'b', count: 2 }]);
    expect(buildClusterEdges(graph, model, 0)).toEqual([]);
  });

  it('collects member-local pairs for in-cluster edges only', () => {
    const graph = graphWithEdges();
    const model = buildOverviewModel(graph);
    const aIndex = model.clusters.findIndex((c) => c.key === 'a');
    const bIndex = model.clusters.findIndex((c) => c.key === 'b');
    const pairs = clusterEdgePairs(graph, model);
    expect([...(pairs[aIndex] ?? [])]).toEqual([0, 1]);
    expect(pairs[bIndex]).toHaveLength(0);
  });
});

describe('geometry', () => {
  it('grows with the member count and fits the box', () => {
    expect(clusterRadius(10_000)).toBeGreaterThan(clusterRadius(100));
    expect(clusterRadius(1)).toBeGreaterThan(0);
    expect(clusterBoxSide(100)).toBeGreaterThan(2 * clusterRadius(100));
  });

  it('places discs at the centre of their ELK boxes', () => {
    const model = buildOverviewModel(makeGraph({ tables: 10, procs: 0, schemas: 2 }));
    const first = model.clusters[0];
    if (!first) throw new Error('no cluster');
    const discs = discsFromBoxes(model.clusters, { [first.key]: { x: 100, y: 200 } });
    const disc = discs.get(first.key);
    expect(disc?.cx).toBe(100 + clusterBoxSide(first.count) / 2);
    expect(disc?.cy).toBe(200 + clusterBoxSide(first.count) / 2);
    expect(disc?.r).toBe(clusterRadius(first.count));
  });

  it('seed positions are deterministic, inside the unit disc and distinct', () => {
    const a = seedPositions(200);
    const b = seedPositions(200);
    expect([...a]).toEqual([...b]);
    const keys = new Set<string>();
    for (let i = 0; i < 200; i++) {
      expect(Math.hypot(a[2 * i] ?? 9, a[2 * i + 1] ?? 9)).toBeLessThanOrEqual(1);
      keys.add(`${a[2 * i]},${a[2 * i + 1]}`);
    }
    expect(keys.size).toBe(200);
  });

  it('maps unit positions into a disc', () => {
    expect(toWorld({ cx: 10, cy: 20, r: 5 }, 1, -1)).toEqual({ x: 15, y: 15 });
  });
});
