import { describe, expect, it } from 'vitest';
import { computeView } from '../clustering';
import { applyFilters, createDefaultFilters } from '../filters';
import { buildIndex } from '../model';
import { makeGraph } from '../test-utils';
import { createWorkerEngine } from './engines';
import { LayoutCancelled, type LayoutEngine, type LayoutRequest, type WorkerRequest, type WorkerResponse } from './types';
import { ViewLayouter } from './view-layout';

class FakeWorker {
  terminated = false;
  posted: WorkerRequest[] = [];
  onmessage: ((e: MessageEvent<WorkerResponse>) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  postMessage(m: WorkerRequest): void {
    this.posted.push(m);
  }
  terminate(): void {
    this.terminated = true;
  }
  reply(id: number): void {
    const data: WorkerResponse = { kind: 'layout', id, ok: true, result: { positions: {}, width: 1, height: 1 } };
    this.onmessage?.({ data } as MessageEvent<WorkerResponse>);
  }
}

const req: LayoutRequest = { nodes: [{ id: 'a', width: 1, height: 1 }], edges: [] };

function fakeEngine(workers: FakeWorker[]) {
  return createWorkerEngine(() => {
    const w = new FakeWorker();
    workers.push(w);
    return w as unknown as Worker;
  });
}

describe('worker engine cancel', () => {
  it('rejects in-flight layouts, replaces the busy worker and ignores its late replies', async () => {
    const workers: FakeWorker[] = [];
    const engine = fakeEngine(workers);
    const stale = engine.layout(req);
    engine.cancel();
    await expect(stale).rejects.toBeInstanceOf(LayoutCancelled);
    expect(workers).toHaveLength(2);
    expect(workers[0]?.terminated).toBe(true);

    const fresh = engine.layout(req);
    expect(workers[1]?.posted).toHaveLength(1);
    workers[0]?.reply(1); // late reply from the terminated worker must not resolve anything
    workers[1]?.reply(workers[1].posted[0]?.id ?? -1);
    await expect(fresh).resolves.toMatchObject({ width: 1 });
  });

  it('does not restart an idle worker', () => {
    const workers: FakeWorker[] = [];
    const engine = fakeEngine(workers);
    engine.cancel();
    expect(workers).toHaveLength(1);
    expect(workers[0]?.terminated).toBe(false);
  });
});

describe('ViewLayouter.cancelInFlight', () => {
  it('cancels the engine only while a layout is running', async () => {
    let cancels = 0;
    let release: (() => void) | null = null;
    const engine: LayoutEngine = {
      layout: () => {
        const empty = { positions: {}, width: 0, height: 0 };
        if (release !== null) return Promise.resolve(empty);
        return new Promise((resolve) => {
          release = () => resolve(empty);
        });
      },
      cancel: () => {
        cancels++;
      },
      dispose: () => undefined,
    };
    const graph = makeGraph({ tables: 6, procs: 2, schemas: 1 });
    const index = buildIndex(graph);
    const view = computeView(index, applyFilters(index, createDefaultFilters(index)), {
      toggles: new Map(),
      focus: null,
      anchorId: null,
      progressiveHops: 1,
    });
    const layouter = new ViewLayouter(engine);
    layouter.cancelInFlight();
    expect(cancels).toBe(0);
    const running = layouter.layout(view, index.sha);
    await Promise.resolve();
    layouter.cancelInFlight();
    expect(cancels).toBe(1);
    (release as (() => void) | null)?.();
    await running.catch(() => undefined);
  });
});
