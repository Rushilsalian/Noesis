import { createDefaultViewerWorker, prewarmViewerWorkers } from './worker/default-worker';
import { parseGraphInWorker, type ParseOptions, type ParseResult } from './worker/clients';

/** parseGraphInWorker with the bundler-resolved worker (for the Next.js apps). */
export function parseGraphFile(source: string | Blob, options: Omit<ParseOptions, 'createWorker'> = {}): Promise<ParseResult> {
  prewarmViewerWorkers(2);
  return parseGraphInWorker(source, { ...options, createWorker: createDefaultViewerWorker });
}
