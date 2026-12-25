import { describe, expect, it, vi } from 'vitest';
import { computeView } from '../clustering';
import { applyFilters, createDefaultFilters } from '../filters';
import { createMemoryCache } from '../layout-cache';
import { buildIndex } from '../model';
import { makeGraph } from '../test-utils';
import type { LayoutEngine, LayoutRequest, LayoutResult } from './types';
import { ViewLayouter } from './view-layout';

function engine(): LayoutEngine & { calls: number } {
  const e = {
    calls: 0,
    layout(request: LayoutRequest): Promise<LayoutResult> {
      e.calls++;
      return Promise.resolve({
        positions: Object.fromEntries(request.nodes.map((n, i) => [n.id, { x: i * 10, y: 0 }])),
        width: request.nodes.length * 10,
        height: 60,
      });
    },
    cancel: () => undefined,
    dispose: () => undefined,
  };
  return e;
}

const index = buildIndex(makeGraph({ tables: 20, procs: 10, schemas: 2 }));
const view = computeView(index, applyFilters(index, createDefaultFilters(index)), {
  toggles: new Map(),
  focus: null,
  anchorId: null,
  progressiveHops: 1,
});

describe('ViewLayouter with a persistent cache', () => {
  it('a fresh layouter (new page load) reads cluster layouts from the cache instead of running ELK', async () => {
    const cache = createMemoryCache();
    const first = engine();
    await new ViewLayouter(first, () => Promise.resolve(cache)).layout(view, 'sha-1');
    // 2 expanded clusters + the top level
    expect(first.calls).toBe(3);

    const second = engine();
    const layouter = new ViewLayouter(second, () => Promise.resolve(cache));
    await layouter.layout(view, 'sha-1');
    expect(second.calls).toBe(1); // only the top-level cluster boxes
    expect(layouter.stats.cacheHits).toBe(2);
  });

  it('keys by graph sha, so another graph does not hit', async () => {
    const cache = createMemoryCache();
    await new ViewLayouter(engine(), () => Promise.resolve(cache)).layout(view, 'sha-1');
    const other = engine();
    await new ViewLayouter(other, () => Promise.resolve(cache)).layout(view, 'sha-2');
    expect(other.calls).toBe(3);
  });

  it('still lays out when the cache fails', async () => {
    const e = engine();
    const failing = vi.fn(() => Promise.reject(new Error('no storage')));
    await new ViewLayouter(e, failing).layout(view, 'sha-1');
    expect(e.calls).toBe(3);
  });
});
