/**
 * Level of detail for the WebGL overview. Sigma's camera `ratio` is 1 when the whole graph fits and
 * gets smaller as the user zooms in.
 */
/** Object names are drawn at or below this ratio (about 4x zoom). */
export const NODE_LABEL_RATIO = 0.25;
/** Schema names are drawn above this ratio; once zoomed deep into a schema they are redundant. */
export const CLUSTER_LABEL_MIN_RATIO = 0.06;
/** Edges of the whole graph are drawn only at or below this ratio (about 10x zoom); before that they are noise and the costliest part of a frame. */
export const EDGE_RATIO = 0.1;
/** Above this many clusters on screen only the biggest get a label. */
export const MAX_CLUSTER_LABELS = 60;

export interface OverviewLod {
  nodeLabels: boolean;
  clusterLabels: boolean;
  edges: boolean;
}

export function overviewLod(ratio: number): OverviewLod {
  return { nodeLabels: ratio <= NODE_LABEL_RATIO, clusterLabels: ratio > CLUSTER_LABEL_MIN_RATIO, edges: ratio <= EDGE_RATIO };
}

export function lodEquals(a: OverviewLod, b: OverviewLod): boolean {
  return a.nodeLabels === b.nodeLabels && a.clusterLabels === b.clusterLabels && a.edges === b.edges;
}

export interface LabelCandidate {
  key: string;
  count: number;
  x: number;
  y: number;
}

/** Cluster labels to draw: those whose centre is inside the viewport, biggest first, at most `max`. */
export function visibleClusterLabels(
  candidates: readonly LabelCandidate[],
  width: number,
  height: number,
  max: number = MAX_CLUSTER_LABELS,
): LabelCandidate[] {
  return candidates
    .filter((c) => c.x >= 0 && c.y >= 0 && c.x <= width && c.y <= height)
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
    .slice(0, max);
}

/** Node radius in sigma size units: grows slowly with degree so hubs stand out. */
export function nodeSize(degree: number): number {
  return 1.8 + Math.min(3.2, Math.log2(1 + degree) * 0.7);
}
