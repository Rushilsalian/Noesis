import { describe, expect, it } from 'vitest';
import {
  CLUSTER_THRESHOLD,
  PROGRESSIVE_THRESHOLD,
  clusterId,
  computeView,
  neighbourhood,
  type ViewOptions,
} from './clustering';
import { applyFilters, createDefaultFilters } from './filters';
import { buildIndex } from './model';
import { EXTERNAL_CLUSTER } from './model';
import { makeGraph } from './test-utils';

const none: ViewOptions = { toggles: new Map(), focus: null, anchorId: null, progressiveHops: 1 };

function view(graph: ReturnType<typeof makeGraph>, options: Partial<ViewOptions> = {}) {
  const index = buildIndex(graph);
  const filtered = applyFilters(index, createDefaultFilters(index));
  return { index, filtered, model: computeView(index, filtered, { ...none, ...options }) };
}

const allFour = new Map(['s0', 's1', 's2', 's3'].map((k) => [k, true] as const));

describe('computeView', () => {
  it('expands every schema at or below the threshold', () => {
    const { model } = view(makeGraph({ tables: 30, procs: 10, schemas: 3 }));
    expect(model.mode).toBe('clustered');
    expect(model.clusters.every((c) => c.expanded)).toBe(true);
    expect(model.objects).toHaveLength(40);
    // Edges inside a schema stay individual; cross-schema ones are bundled per (cluster pair, kind).
    const intra = model.edges.filter((e) => !e.aggregated);
    expect(intra.every((e) => e.from.split(']')[0] === e.to.split(']')[0])).toBe(true);
    const bundles = model.edges.filter((e) => e.id.startsWith('bundle:'));
    expect(bundles.length).toBeGreaterThan(0);
    expect(bundles.every((b) => b.from !== b.to && b.kinds.length === 1)).toBe(true);
    expect(new Set(bundles.map((b) => b.id)).size).toBe(bundles.length);
    // Every cross-schema edge is kept for reveal, and bundle counts add up to them.
    expect(bundles.reduce((n, b) => n + b.count, 0)).toBe(model.crossEdges.length);
    expect(model.crossEdges.every((e) => !e.aggregated && e.from.split(']')[0] !== e.to.split(']')[0])).toBe(true);
    expect(model.edges.length).toBe(intra.length + bundles.length);
  });

  it('shows individual edges, not bundles, in focus mode', () => {
    const { model } = view(makeGraph({ tables: 30, procs: 10, schemas: 3 }), {
      focus: { nodeId: '[s0].[usp_0]', hops: 2, direction: 'both' },
    });
    expect(model.crossEdges).toEqual([]);
    expect(model.edges.every((e) => !e.aggregated)).toBe(true);
  });

  it('starts collapsed by schema above 500 nodes and aggregates edges', () => {
    const graph = makeGraph({ tables: 400, procs: 200, schemas: 6 });
    expect(graph.nodes.length).toBeGreaterThan(CLUSTER_THRESHOLD);
    const { model } = view(graph);
    expect(model.clusters).toHaveLength(6);
    expect(model.clusters.every((c) => !c.expanded)).toBe(true);
    expect(model.objects).toHaveLength(0);
    expect(model.edges.length).toBeGreaterThan(0);
    expect(model.edges.every((e) => e.aggregated && e.from !== e.to)).toBe(true);
    const total = model.edges.reduce((n, e) => n + e.count, 0);
    expect(total).toBeLessThanOrEqual(graph.edges.length);
  });

  it('expanding one cluster shows its objects and keeps others collapsed', () => {
    const graph = makeGraph({ tables: 400, procs: 200, schemas: 6 });
    const { model } = view(graph, { toggles: new Map([['s0', true]]) });
    const s0 = model.clusters.find((c) => c.key === 's0');
    expect(s0?.expanded).toBe(true);
    expect(model.objects.every((o) => o.clusterKey === 's0')).toBe(true);
    expect(model.objects).toHaveLength(s0?.total ?? -1);
    expect(model.clusters.filter((c) => c.expanded)).toHaveLength(1);
    // Edges between an s0 object and a collapsed cluster end at the cluster id.
    expect(model.edges.some((e) => e.aggregated && (e.from.startsWith('[') || e.to.startsWith('[')))).toBe(true);
  });

  it('user collapse overrides the default for small graphs', () => {
    const { model } = view(makeGraph({ tables: 30, procs: 10, schemas: 3 }), { toggles: new Map([['s1', false]]) });
    expect(model.clusters.find((c) => c.key === 's1')?.expanded).toBe(false);
    expect(model.objects.some((o) => o.clusterKey === 's1')).toBe(false);
  });

  it('switches to a progressive neighbourhood above the visible-node threshold', () => {
    const graph = makeGraph({ tables: 1500, procs: 1000, schemas: 4 });
    const { model } = view(graph, { toggles: allFour });
    expect(model.mode).toBe('progressive');
    expect(model.focus?.direction).toBe('both');
    expect(model.visibleObjectCount).toBeLessThan(PROGRESSIVE_THRESHOLD);
    expect(model.visibleObjectCount).toBeGreaterThan(1);
    expect(model.totalNodes).toBe(2500);
    const anchor = model.focus?.nodeId;
    expect(model.objects.some((o) => o.id === anchor)).toBe(true);
  });

  it('uses the given anchor, and more hops give a bigger neighbourhood', () => {
    const graph = makeGraph({ tables: 1500, procs: 1000, schemas: 4 });
    const one = view(graph, { toggles: allFour, anchorId: '[s1].[usp_5]', progressiveHops: 1 }).model;
    const two = view(graph, { toggles: allFour, anchorId: '[s1].[usp_5]', progressiveHops: 2 }).model;
    expect(one.focus?.nodeId).toBe('[s1].[usp_5]');
    expect(two.visibleObjectCount).toBeGreaterThan(one.visibleObjectCount);
  });

  it('focus mode shows only the neighbourhood, expanded', () => {
    const { model } = view(makeGraph({ tables: 30, procs: 10, schemas: 3 }), {
      focus: { nodeId: '[s0].[usp_0]', hops: 1, direction: 'up' },
    });
    expect(model.mode).toBe('focus');
    expect(model.objects.length).toBeLessThan(40);
    expect(model.objects.length).toBeGreaterThan(1);
    expect(model.clusters.every((c) => c.expanded)).toBe(true);
    // upstream of a procedure is the tables it reads, so no other procedure appears
    expect(model.objects.filter((o) => o.node.type === 'procedure')).toHaveLength(1);
  });

  it('ignores focus on a node removed by filters', () => {
    const graph = makeGraph({ tables: 30, procs: 10, schemas: 3 });
    const index = buildIndex(graph);
    const filtered = applyFilters(index, { ...createDefaultFilters(index), schemas: new Set(['s1']) });
    const model = computeView(index, filtered, {
      ...none,
      focus: { nodeId: '[s0].[usp_0]', hops: 1, direction: 'both' },
    });
    expect(model.mode).toBe('clustered');
  });
});

describe('neighbourhood', () => {
  const filtered = {
    nodeIds: new Set(['a', 'b', 'c', 'd']),
    down: new Map([['a', ['b']], ['b', ['c']], ['c', ['d']]]),
    up: new Map([['b', ['a']], ['c', ['b']], ['d', ['c']]]),
  };

  it('follows direction and hop count', () => {
    expect([...neighbourhood(filtered, { nodeId: 'b', hops: 1, direction: 'down' }).ids].sort()).toEqual(['b', 'c']);
    expect([...neighbourhood(filtered, { nodeId: 'b', hops: 1, direction: 'up' }).ids].sort()).toEqual(['a', 'b']);
    expect([...neighbourhood(filtered, { nodeId: 'b', hops: 2, direction: 'both' }).ids].sort()).toEqual([
      'a',
      'b',
      'c',
      'd',
    ]);
  });

  it('truncates at the cap and reports it', () => {
    const out = neighbourhood(filtered, { nodeId: 'a', hops: 3, direction: 'down' }, 2);
    expect(out.ids.size).toBe(2);
    expect(out.truncated).toBe(true);
  });

  it('uses a stable cluster id format', () => {
    expect(clusterId('dbo')).toBe('cluster:dbo');
  });
});

describe('cluster keys and bundle ids', () => {
  it('does not confuse a schema named "(external)" with the external cluster', () => {
    const graph = makeGraph({ tables: 4, procs: 0, schemas: 1 });
    graph.nodes.push(
      { id: '[(external)].[t]', type: 'table', schema: '(external)', name: 't' },
      { id: '[srv].[db].[dbo].[remote]', type: 'external', schema: 'dbo', name: 'remote' },
    );
    graph.edges.push(
      { id: 'reads:[srv].[db].[dbo].[remote]->[(external)].[t]', from: '[srv].[db].[dbo].[remote]', to: '[(external)].[t]', kind: 'reads', source: 'parsed' },
      { id: 'reads:[(external)].[t]->[s0].[table0]', from: '[(external)].[t]', to: '[s0].[table0]', kind: 'reads', source: 'parsed' },
    );
    const { model } = view(graph);
    const keys = model.clusters.map((c) => c.key);
    expect(new Set(keys).size).toBe(3);
    expect(keys).toContain('(external)');
    expect(keys).toContain(EXTERNAL_CLUSTER);
    const bundleIds = model.edges.filter((e) => e.id.startsWith('bundle:')).map((e) => e.id);
    expect(bundleIds).toHaveLength(2);
    expect(new Set(bundleIds).size).toBe(2);
    expect(bundleIds.every((id) => id.startsWith('bundle:[') && id.endsWith(']'))).toBe(true);
  });
});
