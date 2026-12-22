import { describe, expect, it, vi } from 'vitest';
import { createMemoryCache } from '../layout-cache';
import type { LayoutRequest, LayoutResult } from '../layout/types';
import { makeGraph } from '../test-utils';
import type { ForceLayoutInput } from './force-layout';
import { OverviewStore, type OverviewEvent } from './store';

const graph = makeGraph({ tables: 60, procs: 40, schemas: 4 });

function boxes(request: LayoutRequest): Promise<LayoutResult> {
  const positions: LayoutResult['positions'] = {};
  request.nodes.forEach((n, i) => (positions[n.id] = { x: i * 1000, y: 0 }));
  return Promise.resolve({ positions, width: 1, height: 1 });
}

const force = (input: ForceLayoutInput): Promise<Float32Array> => {
  const out = new Float32Array(input.nodeCount * 2);
  out.fill(0.5);
  return Promise.resolve(out);
};

describe('OverviewStore', () => {
  it('is drawable straight away: every node has a seed position before any worker answers', () => {
    const store = new OverviewStore({ graph, sha: 's', cache: createMemoryCache(), runBoxes: boxes });
    const unique = new Set<string>();
    for (let i = 0; i < graph.nodes.length; i++) unique.add(`${store.local[2 * i]},${store.local[2 * i + 1]},${store.model.clusterOfNode[i]}`);
    expect(unique.size).toBe(graph.nodes.length);
    expect(store.status).toBe('layout');
  });

  it('lays out boxes, then refines each cluster and reports progress and idle', async () => {
    const events: OverviewEvent['type'][] = [];
    const onIdle = vi.fn();
    const runForce = vi.fn(force);
    const store = new OverviewStore({ graph, sha: 's', cache: createMemoryCache(), runBoxes: boxes, runForce, onIdle });
    store.subscribe((e) => events.push(e.type));
    await store.start();
    expect(store.status).toBe('ready');
    expect(store.discs?.size).toBe(4);
    expect(store.refinable).toBe(4);
    expect(store.refined).toBe(4);
    expect(runForce).toHaveBeenCalledTimes(4);
    expect(events[0]).toBe('boxes');
    expect(events.filter((e) => e === 'cluster')).toHaveLength(4);
    expect(onIdle).toHaveBeenCalledTimes(1);
    // refined positions were written into `local`
    const first = store.model.clusters[0]?.members[0] ?? 0;
    expect(store.local[2 * first]).toBe(0.5);
  });

  it('refines the biggest clusters first', async () => {
    const sizes: number[] = [];
    const store = new OverviewStore({
      graph,
      sha: 's',
      cache: createMemoryCache(),
      runBoxes: boxes,
      runForce: (input) => {
        sizes.push(input.nodeCount);
        return force(input);
      },
    });
    await store.start();
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
  });

  it('reuses cached layouts: a second open of the same graph runs neither ELK nor ForceAtlas2', async () => {
    const cache = createMemoryCache();
    const first = new OverviewStore({ graph, sha: 'same', cache, runBoxes: boxes, runForce: force });
    await first.start();
    const runBoxes = vi.fn(boxes);
    const runForce = vi.fn(force);
    const second = new OverviewStore({ graph, sha: 'same', cache, runBoxes, runForce });
    await second.start();
    expect(runBoxes).not.toHaveBeenCalled();
    expect(runForce).not.toHaveBeenCalled();
    expect(second.cacheHits).toBe(1 + 4);
    expect([...second.local]).toEqual([...first.local]);
  });

  it('does not share cache entries between different graphs', async () => {
    const cache = createMemoryCache();
    await new OverviewStore({ graph, sha: 'one', cache, runBoxes: boxes, runForce: force }).start();
    const runBoxes = vi.fn(boxes);
    await new OverviewStore({ graph, sha: 'two', cache, runBoxes }).start();
    expect(runBoxes).toHaveBeenCalledTimes(1);
  });

  it('ignores a cached entry of the wrong shape', async () => {
    const cache = createMemoryCache();
    await new OverviewStore({ graph, sha: 'x', cache, runBoxes: boxes }).start();
    const store0 = new OverviewStore({ graph, sha: 'x', cache, runBoxes: boxes });
    await cache.put(`x|ov-boxes2|${store0.model.clusters.length}`, { nope: true });
    const runBoxes = vi.fn(boxes);
    await new OverviewStore({ graph, sha: 'x', cache, runBoxes }).start();
    expect(runBoxes).toHaveBeenCalledTimes(1);
  });

  it('reports an error status when ELK fails and still releases the worker', async () => {
    const onIdle = vi.fn();
    const store = new OverviewStore({
      graph,
      sha: 's',
      cache: createMemoryCache(),
      runBoxes: () => Promise.reject(new Error('elk exploded')),
      runForce: force,
      onIdle,
    });
    await store.start();
    expect(store.status).toBe('error');
    expect(store.errorMessage).toBe('elk exploded');
    expect(onIdle).toHaveBeenCalled();
  });

  it('stays ready when one cluster fails to refine and keeps its seed positions', async () => {
    const onIdle = vi.fn();
    let calls = 0;
    const runForce = vi.fn((input: ForceLayoutInput) => (++calls === 1 ? Promise.reject(new Error('worker died')) : force(input)));
    const store = new OverviewStore({ graph, sha: 's', cache: createMemoryCache(), runBoxes: boxes, runForce, onIdle });
    await store.start();
    expect(store.status).toBe('ready');
    expect(store.errorMessage).toBe('');
    expect(runForce).toHaveBeenCalledTimes(4);
    expect(store.refined).toBe(3);
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('holds refinement while paused and continues after resume', async () => {
    const store = new OverviewStore({ graph, sha: 's', cache: createMemoryCache(), runBoxes: boxes, runForce: force });
    store.pause();
    const done = store.start();
    await new Promise((r) => setTimeout(r, 20));
    expect(store.status).toBe('ready');
    expect(store.refined).toBe(0);
    store.resume();
    await done;
    expect(store.refined).toBe(4);
  });

  it('stops refining and cancels the worker when disposed', async () => {
    const cancelForce = vi.fn();
    let calls = 0;
    const store = new OverviewStore({
      graph,
      sha: 's',
      cache: createMemoryCache(),
      runBoxes: boxes,
      runForce: (input) => {
        calls++;
        store.dispose();
        return force(input);
      },
      cancelForce,
    });
    await store.start();
    expect(calls).toBe(1);
    expect(cancelForce).toHaveBeenCalled();
    expect(store.refined).toBe(0);
  });
});
