/** Default worker for bundlers that understand `new Worker(new URL(...))` (Next.js, webpack, Vite). */
import { createWorkerPool } from './clients';

const pool = createWorkerPool(
  () => new Worker(new URL('./viewer.worker.ts', import.meta.url), { type: 'module' }),
);

/** Starts the viewer workers early (call when a file is chosen) so they boot while it is read. */
export function prewarmViewerWorkers(count = 2): void {
  pool.prewarm(count);
}

export function createDefaultViewerWorker(): Worker {
  return pool.take();
}
