import { parseLineageGraph } from '@noesis/lineage-viewer';
import type { LineageGraph } from '@noesis/shared';

/** Files larger than this are refused before reading (same cap as the viewer). */
export const MAX_FILE_BYTES = 200 * 1024 * 1024;

export type ReadOutcome = { ok: true; graph: LineageGraph } | { ok: false; errors: string[] };

/** FileReader -> JSON.parse -> Zod, entirely in the browser. There is no fetch or upload here. */
export function readGraphFile(file: File): Promise<ReadOutcome> {
  if (file.size > MAX_FILE_BYTES) {
    return Promise.resolve({
      ok: false,
      errors: [`This file is ${Math.round(file.size / 1048576)} MB; files up to 200 MB can be compared.`],
    });
  }
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      // A UTF-8 byte order mark would make JSON.parse fail; the CLI accepts it too.
      resolve(parseLineageGraph(text.replace(/^﻿/, '')));
    };
    reader.onerror = () => resolve({ ok: false, errors: ['The file could not be read.'] });
    reader.readAsText(file);
  });
}
