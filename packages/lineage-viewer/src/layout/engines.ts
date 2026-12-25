import type { ELK } from 'elkjs/lib/elk-api';
import { runElk } from './run-elk';
import {
  LayoutCancelled,
  type LayoutEngine,
  type LayoutRequest,
  type LayoutResult,
  type WorkerRequest,
  type WorkerResponse,
} from './types';

/** Engine backed by a Web Worker created by `createWorker`. */
export function createWorkerEngine(createWorker: () => Worker): LayoutEngine {
  let worker = createWorker();
  let nextId = 1;
  const pending = new Map<number, { resolve: (r: LayoutResult) => void; reject: (e: Error) => void }>();

  const failAll = (message: string): void => {
    for (const p of pending.values()) p.reject(new Error(message));
    pending.clear();
  };

  const attach = (w: Worker): void => {
    w.onmessage = (event: MessageEvent<WorkerResponse>) => {
      if (w !== worker) return; // late message from a replaced worker
      const msg = event.data;
      if (msg.kind !== 'layout') return;
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.ok) p.resolve(msg.result);
      else p.reject(new Error(msg.error));
    };
    w.onerror = (event) => {
      if (w !== worker) return;
      // The broken worker would swallow the next request: replace it.
      w.terminate();
      try {
        worker = createWorker();
        attach(worker);
      } catch {
        /* surfaces on the next layout call */
      }
      failAll(event.message ? `Layout worker failed: ${event.message}` : 'Layout worker failed');
    };
  };
  attach(worker);

  return {
    layout(request: LayoutRequest): Promise<LayoutResult> {
      return new Promise<LayoutResult>((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        const message: WorkerRequest = { kind: 'layout', id, request };
        worker.postMessage(message);
      });
    },
    cancel(): void {
      if (pending.size === 0) return;
      for (const p of pending.values()) p.reject(new LayoutCancelled());
      pending.clear();
      worker.terminate();
      worker = createWorker();
      attach(worker);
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
    cancel: () => undefined,
    dispose: () => undefined,
  };
}
