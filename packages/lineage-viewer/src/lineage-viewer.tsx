'use client';

import type { LineageGraph } from '@noesis/shared';
import { createDefaultEngine } from './layout/default-engine';
import { LineageViewerCore } from './lineage-viewer-core';

export interface LineageViewerProps {
  graph: LineageGraph;
  /** Class for the outer element. It needs a definite height (default `h-full w-full`). */
  className?: string;
  /** File name (without extension) for PNG/SVG export. */
  exportName?: string;
}

/** Interactive lineage graph viewer. Layout runs in a Web Worker; nothing is sent over the network. */
export function LineageViewer({ graph, className, exportName }: LineageViewerProps) {
  return (
    <LineageViewerCore
      graph={graph}
      createEngine={createDefaultEngine}
      {...(className !== undefined ? { className } : {})}
      {...(exportName !== undefined ? { exportName } : {})}
    />
  );
}
