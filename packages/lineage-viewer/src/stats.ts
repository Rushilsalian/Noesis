import type { ViewModel } from './clustering';

const fmt = (n: number): string => n.toLocaleString('en-US');

/** Underlying graph edges represented by the drawn edges (bundles count their members). */
export function representedEdgeCount(view: ViewModel): number {
  return view.edges.reduce((n, e) => n + e.count, 0);
}

/** Totals are the full graph's counts, not the filtered ones. */
export function formatStats(view: ViewModel, graphNodeCount: number, graphEdgeCount: number): string {
  if (view.mode === 'clustered' && view.visibleObjectCount === 0) {
    return `${fmt(graphNodeCount)} objects in ${fmt(view.clusters.length)} schemas (collapsed)`;
  }
  return `${fmt(view.visibleObjectCount)} of ${fmt(graphNodeCount)} objects shown, ${fmt(representedEdgeCount(view))} of ${fmt(graphEdgeCount)} edges`;
}
