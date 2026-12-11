import type { LineageGraph } from '@noesis/shared';
import { parseLineageGraph } from '../parse';
import type { ForceLayoutInput } from '../overview/force-layout';
import type { JobReply, JobRequest, ParseStage } from './protocol';

export type ParseResult =
  | { ok: true; graph: LineageGraph; sha256: string | null; bytes: number }
  | { ok: false; errors: string[] };

export interface ParseOptions {
  /** Creates the viewer worker. Without it (or without Worker support) parsing runs on the main thread. */
  createWorker?: () => Worker;
  onProgress?: (stage: ParseStage) => void;
  signal?: AbortSignal;
}

let nextJobId = 1;

async function parseOnMainThread(source: string | Blob): Promise<ParseResult> {
  const text = typeof source === 'string' ? source : await source.text();
  const outcome = parseLineageGraph(text.replace(/^﻿/, ''));
  return outcome.ok
    ? { ok: true, graph: outcome.graph, sha256: null, bytes: typeof source === 'string' ? new TextEncoder().encode(text).length : source.size }
    : { ok: false, errors: outcome.errors };
}

/**
 * Reads, hashes, parses and validates a lineage file in a Web Worker so a big file never freezes the
 * page. If workers are unavailable or the worker dies, it falls back to the main thread. Resolves with
 * readable errors instead of rejecting; an aborted call rejects with an AbortError.
 */
export async function parseGraphInWorker(source: string | Blob, options: ParseOptions = {}): Promise<ParseResult> {
  const { createWorker, onProgress, signal } = options;
  if (signal?.aborted) throw new DOMException('Parsing was cancelled', 'AbortError');
  let worker: Worker;
  try {
    if (!createWorker) return await parseOnMainThread(source);
    worker = createWorker();
  } catch {
    return parseOnMainThread(source);
  }
  const id = nextJobId++;
  return new Promise<ParseResult>((resolve, reject) => {
    const finish = (): void => {
      signal?.removeEventListener('abort', onAbort);
      worker.terminate();
    };
    const onAbort = (): void => {
      finish();
      reject(new DOMException('Parsing was cancelled', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    worker.onmessage = (event: MessageEvent<JobReply>) => {
      const reply = event.data;
      if (reply.id !== id) return;
      if (reply.kind === 'progress') {
        onProgress?.(reply.stage);
      } else if (reply.kind === 'parse') {
        finish();
        resolve(
          reply.ok
            ? { ok: true, graph: reply.graph, sha256: reply.sha256, bytes: reply.bytes }
            : { ok: false, errors: reply.errors },
        );
      }
    };
    worker.onerror = () => {
      finish();
      onProgress?.('parsing');
      parseOnMainThread(source).then(resolve, reject);
    };
    const request: JobRequest = { kind: 'parse', id, source };
    worker.postMessage(request);
  });
}

/** Runs ForceAtlas2 jobs in a worker, one at a time. */
export interface ForceRunner {
  run(input: ForceLayoutInput): Promise<Float32Array>;
  /** Abandons the running job (the worker is replaced). */
  cancel(): void;
  dispose(): void;
}

export class ForceCancelled extends Error {
  constructor() {
    super('Force layout cancelled');
    this.name = 'ForceCancelled';
  }
}

export function createForceRunner(createWorker: () => Worker): ForceRunner {
  let worker: Worker | null = null;
  const pending = new Map<number, { resolve: (p: Float32Array) => void; reject: (e: Error) => void }>();
  const attach = (): Worker => {
    const w = createWorker();
    w.onmessage = (event: MessageEvent<JobReply>) => {
      if (w !== worker) return;
      const reply = event.data;
      if (reply.kind !== 'force') return;
      const p = pending.get(reply.id);
      if (!p) return;
      pending.delete(reply.id);
      if (reply.ok) p.resolve(reply.positions);
      else p.reject(new Error(reply.error));
    };
    w.onerror = (event) => {
      if (w !== worker) return;
      // A worker that errored is unusable: drop it so the next run starts a fresh one.
      worker = null;
      try {
        w.terminate();
      } catch {
        /* already gone */
      }
      for (const p of pending.values()) p.reject(new Error(event.message || 'Force layout worker failed'));
      pending.clear();
    };
    return w;
  };
  return {
    run(input) {
      worker ??= attach();
      const w = worker;
      return new Promise<Float32Array>((resolve, reject) => {
        const id = nextJobId++;
        pending.set(id, { resolve, reject });
        const request: JobRequest = { kind: 'force', id, input };
        w.postMessage(request);
      });
    },
    cancel() {
      if (pending.size === 0) return;
      for (const p of pending.values()) p.reject(new ForceCancelled());
      pending.clear();
      worker?.terminate();
      worker = null;
    },
    dispose() {
      for (const p of pending.values()) p.reject(new ForceCancelled());
      pending.clear();
      worker?.terminate();
      worker = null;
    },
  };
}

export interface WorkerPool {
  /** Starts `count` workers now so their script is compiled by the time they are needed. */
  prewarm(count: number): void;
  /** A prewarmed worker if there is one, otherwise a new one. */
  take(): Worker;
}

/**
 * Booting the viewer worker (it bundles ELK) takes a noticeable moment on a slow machine. Starting
 * it while the page is still reading the file lets that boot overlap with parsing.
 */
export function createWorkerPool(factory: () => Worker): WorkerPool {
  const spare: Worker[] = [];
  return {
    prewarm(count) {
      try {
        while (spare.length < count) spare.push(factory());
      } catch {
        /* no worker support: take() reports it where it is used */
      }
    },
    take() {
      return spare.pop() ?? factory();
    },
  };
}
