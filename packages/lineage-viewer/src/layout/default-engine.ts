import { createWorkerEngine } from './engines';
import type { LayoutEngine } from './types';

/** Default engine for bundlers that understand `new Worker(new URL(...))` (Next.js, webpack, Vite). */
export function createDefaultEngine(): LayoutEngine {
  return createWorkerEngine(
    () => new Worker(new URL('../worker/viewer.worker.ts', import.meta.url), { type: 'module' }),
  );
}
