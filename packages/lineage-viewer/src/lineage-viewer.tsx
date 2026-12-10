'use client';

import type { LineageGraph } from '@noesis/shared';
import type { DiffNodeStatus } from './analysis';
import { createDefaultEngine } from './layout/default-engine';
import { LineageViewerCore } from './lineage-viewer-core';

export interface LineageViewerProps {
  graph: LineageGraph;
  /** Class for the outer element. It needs a definite height (default `h-full w-full`). */
  className?: string;
  /** File name (without extension) for PNG/SVG export. */
  exportName?: string;
  /** When comparing two graphs: each node's status, drawn as a coloured frame. */
  diffStatus?: ReadonlyMap<string, DiffNodeStatus>;
}

/** Interactive lineage graph viewer. Layout runs in a Web Worker; nothing is sent over the network. */
export function LineageViewer({ graph, className, exportName, diffStatus }: LineageViewerProps) {
  return (
    <LineageViewerCore
      graph={graph}
      createEngine={createDefaultEngine}
      {...(className !== undefined ? { className } : {})}
      {...(exportName !== undefined ? { exportName } : {})}
      {...(diffStatus !== undefined ? { diffStatus } : {})}
    />
  );
}
