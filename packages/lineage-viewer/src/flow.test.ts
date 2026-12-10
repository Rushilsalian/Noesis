import ELK from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import { goldenGraph } from '../../shared/src/__fixtures__/lineage-golden';
import { computeView, type ViewOptions } from './clustering';
import { applyFilters, createDefaultFilters } from './filters';
import { EDGE_STYLES, connectedNodeIds, toFlow, toFlowEdges } from './flow';
import { createInProcessEngine } from './layout/engines';
import { ViewLayouter, layoutBounds } from './layout/view-layout';
import { EXTERNAL_CLUSTER, buildIndex } from './model';
import { makeGraph } from './test-utils';

const opts: ViewOptions = { toggles: new Map(), focus: null, anchorId: null, progressiveHops: 1 };

function viewOf(graph: Parameters<typeof buildIndex>[0], options: Partial<ViewOptions> = {}) {
  const index = buildIndex(graph);
  const filtered = applyFilters(index, createDefaultFilters(index));
  return { index, filtered, view: computeView(index, filtered, { ...opts, ...options }) };
}

// ELK layout is CPU-bound: ~0.4 s alone, several times slower when the whole monorepo suite runs in
// parallel, which intermittently crossed vitest's 5 s default. Give this block headroom instead of flaking.
describe('layout and toFlow', { timeout: 30_000 }, () => {
  it('lays out and transforms the golden graph, parents before children', async () => {
    const { index, view } = viewOf(goldenGraph);
    const layouter = new ViewLayouter(createInProcessEngine(new ELK()));
    const layout = await layouter.layout(view, index.sha);
    const { nodes, edges } = toFlow(view, layout);

    expect(nodes.filter((n) => n.type === 'group').map((g) => g.id).sort()).toEqual([
      'cluster:dbo',
      `cluster:${EXTERNAL_CLUSTER}`,
    ]);
    const firstObject = nodes.findIndex((n) => n.type === 'object');
    expect(nodes.slice(0, firstObject).every((n) => n.type !== 'object')).toBe(true);
    const objects = nodes.filter((n) => n.type === 'object');
    expect(objects).toHaveLength(4);
    expect(objects.every((n) => nodes.some((p) => p.id === n.parentId))).toBe(true);
    expect(edges).toHaveLength(goldenGraph.edges.length);
    expect(layoutBounds(layout)?.width).toBeGreaterThan(0);
  });

  it('places no two objects of a cluster on the same spot', async () => {
    const { index, view } = viewOf(makeGraph({ tables: 20, procs: 8, schemas: 1 }));
    const layouter = new ViewLayouter(createInProcessEngine(new ELK()));
    const layout = await layouter.layout(view, index.sha);
    const keys = new Set(view.objects.map((o) => `${layout.objects[o.id]?.x},${layout.objects[o.id]?.y}`));
    expect(keys.size).toBe(view.objects.length);
  });

  it('draws collapsed clusters as cluster nodes with aggregated edges', async () => {
    const { index, view } = viewOf(makeGraph({ tables: 400, procs: 200, schemas: 6 }));
    const layouter = new ViewLayouter(createInProcessEngine(new ELK()));
    const layout = await layouter.layout(view, index.sha);
    const { nodes, edges } = toFlow(view, layout);
    expect(nodes).toHaveLength(6);
    expect(nodes.every((n) => n.type === 'cluster')).toBe(true);
    expect(edges).toHaveLength(view.edges.length);
  });

  it('caches per-cluster layouts so expanding one cluster lays out only that cluster', async () => {
    const graph = makeGraph({ tables: 400, procs: 200, schemas: 6 });
    const layouter = new ViewLayouter(createInProcessEngine(new ELK()));
    const a = viewOf(graph);
    await layouter.layout(a.view, a.index.sha);
    expect(layouter.stats.clusterLayouts).toBe(0);

    const b = viewOf(graph, { toggles: new Map([['s0', true]]) });
    await layouter.layout(b.view, b.index.sha);
    expect(layouter.stats.clusterLayouts).toBe(1);

    const c = viewOf(graph, {
      toggles: new Map([
        ['s0', true],
        ['s1', true],
      ]),
    });
    await layouter.layout(c.view, c.index.sha);
    expect(layouter.stats.clusterLayouts).toBe(2);
    expect(layouter.stats.cacheHits).toBeGreaterThanOrEqual(1);
  });

  it('stops when cancelled', async () => {
    const { index, view } = viewOf(makeGraph({ tables: 30, procs: 10, schemas: 3 }));
    const layouter = new ViewLayouter(createInProcessEngine(new ELK()));
    await expect(layouter.layout(view, index.sha, () => true)).rejects.toThrow('Layout cancelled');
  });
});

describe('edge bundling and highlighting', () => {
  it('draws bundles with count labels and reveals individual cross edges on request', () => {
    const { view } = viewOf(makeGraph({ tables: 30, procs: 10, schemas: 3 }));
    const base = toFlowEdges(view);
    const bundles = base.filter((e) => e.id.startsWith('bundle:'));
    expect(bundles.length).toBeGreaterThan(0);
    expect(bundles.every((e) => typeof e.label === 'string')).toBe(true);
    expect(base.some((e) => e.id.startsWith('reads:') && view.crossEdges.some((c) => c.id === e.id))).toBe(false);
    const revealed = view.crossEdges.slice(0, 2);
    const withRevealed = toFlowEdges(view, { revealed });
    expect(withRevealed).toHaveLength(base.length + revealed.length);
  });

  it('highlights edges of the selected node and dims the rest', () => {
    const { view } = viewOf(makeGraph({ tables: 30, procs: 10, schemas: 3 }));
    const selected = '[s0].[usp_0]';
    const edges = toFlowEdges(view, { selectedId: selected });
    const touching = edges.filter((e) => e.source === selected || e.target === selected);
    const others = edges.filter((e) => e.source !== selected && e.target !== selected);
    expect(touching.length).toBeGreaterThan(0);
    expect(touching.every((e) => e.style?.opacity === 1 && e.style.strokeWidth === 2.5)).toBe(true);
    expect(others.every((e) => (e.style?.opacity as number) < 0.5)).toBe(true);
    expect(connectedNodeIds(view.edges, selected).has(selected)).toBe(true);
  });
});

describe('edge styling from tokens', () => {
  it('uses CSS variables only, so colours follow the theme and the export', () => {
    for (const style of Object.values(EDGE_STYLES)) expect(style.stroke).toMatch(/^var\(--[a-z0-9-]+\)$/);
    const graph = makeGraph({ tables: 6, procs: 3, schemas: 2 });
    const index = buildIndex(graph);
    const filtered = applyFilters(index, createDefaultFilters(index));
    const view = computeView(index, filtered, {
      ...opts,
      toggles: new Map(index.schemas.map((s) => [s, true] as const)),
    });
    const selected = view.edges[0]?.from ?? null;
    for (const edge of toFlowEdges(view, { selectedId: selected })) {
      expect(String(edge.style?.stroke)).toMatch(/^var\(--/);
      expect(edge.markerEnd && typeof edge.markerEnd === 'object' ? edge.markerEnd.color : '').toMatch(/^var\(--/);
      if (edge.labelBgStyle) expect(edge.labelBgStyle.fill).toBe('var(--card)');
    }
  });

  it('animates only selected read/write edges', () => {
    const graph = makeGraph({ tables: 6, procs: 3, schemas: 1 });
    const index = buildIndex(graph);
    const filtered = applyFilters(index, createDefaultFilters(index));
    const view = computeView(index, filtered, {
      ...opts,
      toggles: new Map(index.schemas.map((s) => [s, true] as const)),
    });
    expect(toFlowEdges(view).some((e) => e.animated)).toBe(false);
    const target = view.edges.find((e) => e.kinds[0] === 'reads' || e.kinds[0] === 'writes');
    if (target) {
      const animated = toFlowEdges(view, { selectedId: target.from }).filter((e) => e.animated);
      expect(animated.length).toBeGreaterThan(0);
    }
  });
});
