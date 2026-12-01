import ELK from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import { goldenGraph } from '../../shared/src/__fixtures__/lineage-golden';
import { computeView, type ViewOptions } from './clustering';
import { applyFilters, createDefaultFilters } from './filters';
import { toFlow } from './flow';
import { createInProcessEngine } from './layout/engines';
import { ViewLayouter, layoutBounds } from './layout/view-layout';
import { buildIndex } from './model';
import { makeGraph } from './test-utils';

const opts: ViewOptions = { toggles: new Map(), focus: null, anchorId: null, progressiveHops: 1 };

function viewOf(graph: Parameters<typeof buildIndex>[0], options: Partial<ViewOptions> = {}) {
  const index = buildIndex(graph);
  const filtered = applyFilters(index, createDefaultFilters(index));
  return { index, filtered, view: computeView(index, filtered, { ...opts, ...options }) };
}

describe('layout and toFlow', () => {
  it('lays out and transforms the golden graph, parents before children', async () => {
    const { index, view } = viewOf(goldenGraph);
    const layouter = new ViewLayouter(createInProcessEngine(new ELK()));
    const layout = await layouter.layout(view, index.sha);
    const { nodes, edges } = toFlow(view, layout);

    expect(nodes.filter((n) => n.type === 'group').map((g) => g.id).sort()).toEqual([
      'cluster:(external)',
      'cluster:dbo',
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
