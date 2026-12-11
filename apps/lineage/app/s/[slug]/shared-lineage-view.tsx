'use client';

import type { LineageGraph } from '@noesis/shared';
import { LineageViewer } from '@noesis/lineage-viewer';
import { LineageHeader } from '../../lineage-header';

/**
 * Placeholder for `/lineage/s/[slug]`: renders an already fetched and validated graph.
 * Fetching (signed URL -> Zod) is added by the share work; loading, error and empty states for
 * the fetch belong with that code.
 */
export function SharedLineageView({ graph, title, sha256 }: { graph: LineageGraph; title: string; sha256?: string | null }) {
  return (
    <div className="flex h-screen flex-col bg-background">
      <LineageHeader name={title} />
      <main className="min-h-0 flex-1">
        <LineageViewer graph={graph} exportName="lineage" {...(sha256 !== undefined ? { sha256 } : {})} />
      </main>
    </div>
  );
}
