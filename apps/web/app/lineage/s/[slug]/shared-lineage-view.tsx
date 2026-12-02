'use client';

import type { LineageGraph } from '@noesis/shared';
import { LineageViewer } from '@noesis/lineage-viewer';

/**
 * Placeholder for `/lineage/s/[slug]`: renders an already fetched and validated graph.
 * Fetching (signed URL -> Zod) is added by the share work; loading, error and empty states for
 * the fetch belong with that code.
 */
export function SharedLineageView({ graph, title }: { graph: LineageGraph; title: string }) {
  return (
    <div className="flex h-screen flex-col">
      <header className="border-b border-[var(--border)] px-4 py-2 text-sm">
        <h1 className="font-semibold">{title}</h1>
      </header>
      <div className="min-h-0 flex-1">
        <LineageViewer graph={graph} exportName="lineage" />
      </div>
    </div>
  );
}
