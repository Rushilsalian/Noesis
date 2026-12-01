import type { ELK } from 'elkjs/lib/elk-api';
import { runElk } from './run-elk';
import type { LayoutEngine, LayoutRequest, LayoutResult, WorkerRequest, WorkerResponse } from './types';

/** Engine backed by a Web Worker created by `createWorker`. */
export function createWorkerEngine(createWorker: () => Worker): LayoutEngine {
  const worker = createWorker();
  let nextId = 1;
  const pending = new Map<number, { resolve: (r: LayoutResult) => void; reject: (e: Error) => void }>();

  const failAll = (message: string): void => {
    for (const p of pending.values()) p.reject(new Error(message));
    pending.clear();
  };

  worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const msg = event.data;
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.ok) p.resolve(msg.result);
    else p.reject(new Error(msg.error));
  };
  worker.onerror = (event) => {
    failAll(event.message ? `Layout worker failed: ${event.message}` : 'Layout worker failed');
  };

  return {
    layout(request: LayoutRequest): Promise<LayoutResult> {
      return new Promise<LayoutResult>((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        const message: WorkerRequest = { id, request };
        worker.postMessage(message);
      });
    },
    dispose(): void {
      failAll('Layout cancelled');
      worker.terminate();
    },
  };
}

/** In-process engine (tests, Node). Pass an `ELK` instance. */
export function createInProcessEngine(elk: ELK): LayoutEngine {
  return {
    layout: (request) => runElk(elk, request),
    dispose: () => undefined,
  };
}
