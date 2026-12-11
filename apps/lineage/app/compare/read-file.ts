import { parseGraphFile } from '@noesis/lineage-viewer';
import type { LineageGraph } from '@noesis/shared';

/** Files larger than this are refused before reading (same cap as the viewer). */
export const MAX_FILE_BYTES = 200 * 1024 * 1024;

export type ReadOutcome = { ok: true; graph: LineageGraph } | { ok: false; errors: string[] };

/** Read, JSON.parse and Zod in a Web Worker, entirely in the browser. There is no fetch or upload here. */
export function readGraphFile(file: File): Promise<ReadOutcome> {
  if (file.size > MAX_FILE_BYTES) {
    return Promise.resolve({
      ok: false,
      errors: [`This file is ${Math.round(file.size / 1048576)} MB; files up to 200 MB can be compared.`],
    });
  }
  return parseGraphFile(file).then(
    (outcome): ReadOutcome => (outcome.ok ? { ok: true, graph: outcome.graph } : outcome),
    (): ReadOutcome => ({ ok: false, errors: ['The file could not be read.'] }),
  );
}
