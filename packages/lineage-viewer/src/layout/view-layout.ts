import { isClusterId, type ViewCluster, type ViewModel } from '../clustering';
import type { LayoutCache } from '../layout-cache';
import { fnv1a } from '../model';
import { LayoutCancelled, type LayoutEngine, type LayoutRequest, type LayoutResult } from './types';

export { LayoutCancelled };

export const OBJECT_SIZE = { width: 208, height: 56 } as const;
export const COLLAPSED_CLUSTER_SIZE = { width: 232, height: 84 } as const;
export const GROUP_PADDING = { top: 44, side: 16, bottom: 16 } as const;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ViewLayout {
  /** Cluster boxes by cluster id (absolute). */
  clusters: Record<string, Box>;
  /** Object positions by node id, relative to their cluster box. */
  objects: Record<string, { x: number; y: number }>;
}

const MAX_CACHE_ENTRIES = 256;

function isLayoutResult(value: unknown): value is LayoutResult {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<LayoutResult>;
  return typeof v.width === 'number' && typeof v.height === 'number' && typeof v.positions === 'object' && v.positions !== null;
}

/**
 * Layout in two stages: each expanded cluster is laid out on its own (cached by graph sha, cluster
 * and its member set), then the cluster boxes are laid out against each other using the aggregated
 * edges. Expanding one cluster only lays out that cluster again.
 */
export class ViewLayouter {
  private readonly cache = new Map<string, LayoutResult>();
  stats = { clusterLayouts: 0, cacheHits: 0 };

  private inFlight = 0;

  constructor(
    private readonly engine: LayoutEngine,
    /** Persistent (IndexedDB) cache, opened on first use. Optional. */
    private readonly persist?: () => Promise<LayoutCache>,
  ) {}

  /** Cancels an engine layout that is still running (no-op when idle). */
  cancelInFlight(): void {
    if (this.inFlight > 0) this.engine.cancel();
  }

  private async run(request: LayoutRequest): Promise<LayoutResult> {
    this.inFlight++;
    try {
      return await this.engine.layout(request);
    } finally {
      this.inFlight--;
    }
  }

  dispose(): void {
    this.engine.dispose();
    this.cache.clear();
  }

  private remember(key: string, result: LayoutResult): void {
    this.cache.set(key, result);
    if (this.cache.size > MAX_CACHE_ENTRIES) {
      const oldest = this.cache.keys().next();
      if (!oldest.done) this.cache.delete(oldest.value);
    }
  }

  private async layoutCluster(
    sha: string,
    cluster: ViewCluster,
    view: ViewModel,
    isCancelled: () => boolean,
  ): Promise<LayoutResult> {
    const members = view.objects.filter((o) => o.clusterKey === cluster.key);
    const ids = new Set(members.map((m) => m.id));
    const edges = view.edges.filter((e) => ids.has(e.from) && ids.has(e.to));
    const key = `${sha}|${cluster.key}|${fnv1a([...ids, ...edges.map((e) => e.id)])}`;
    const hit = this.cache.get(key);
    if (hit) {
      this.stats.cacheHits++;
      return hit;
    }
    const stored = await this.readPersisted(key);
    if (stored) {
      this.stats.cacheHits++;
      this.remember(key, stored);
      return stored;
    }
    if (isCancelled()) throw new LayoutCancelled();
    const result = await this.run({
      nodes: members.map((m) => ({ id: m.id, ...OBJECT_SIZE })),
      edges: edges.map((e) => ({ id: e.id, source: e.from, target: e.to })),
    });
    this.stats.clusterLayouts++;
    this.remember(key, result);
    void this.writePersisted(key, result);
    return result;
  }

  private async readPersisted(key: string): Promise<LayoutResult | null> {
    if (!this.persist) return null;
    try {
      const value = await (await this.persist()).get(`detail2|${key}`);
      return isLayoutResult(value) ? value : null;
    } catch {
      return null;
    }
  }

  private async writePersisted(key: string, result: LayoutResult): Promise<void> {
    if (!this.persist) return;
    try {
      await (await this.persist()).put(`detail2|${key}`, result);
    } catch {
      /* the cache is best effort */
    }
  }

  async layout(view: ViewModel, sha: string, isCancelled: () => boolean = () => false): Promise<ViewLayout> {
    const inner = new Map<string, LayoutResult>();
    for (const cluster of view.clusters) {
      if (!cluster.expanded) continue;
      inner.set(cluster.id, await this.layoutCluster(sha, cluster, view, isCancelled));
    }
    if (isCancelled()) throw new LayoutCancelled();

    const sizes = new Map<string, { width: number; height: number }>();
    for (const cluster of view.clusters) {
      const result = inner.get(cluster.id);
      sizes.set(
        cluster.id,
        result
          ? {
              width: Math.max(result.width + GROUP_PADDING.side * 2, COLLAPSED_CLUSTER_SIZE.width),
              height: result.height + GROUP_PADDING.top + GROUP_PADDING.bottom,
            }
          : COLLAPSED_CLUSTER_SIZE,
      );
    }

    const clusterKeyOfObject = new Map(view.objects.map((o) => [o.id, o.clusterKey]));
    const toClusterId = (id: string): string =>
      isClusterId(id) ? id : `cluster:${clusterKeyOfObject.get(id) ?? ''}`;
    const topEdges = new Map<string, { id: string; source: string; target: string }>();
    for (const edge of view.edges) {
      const source = toClusterId(edge.from);
      const target = toClusterId(edge.to);
      if (source === target) continue;
      topEdges.set(`${source}->${target}`, { id: `${source}->${target}`, source, target });
    }

    const top = await this.run({
      nodes: view.clusters.map((c) => ({ id: c.id, ...(sizes.get(c.id) ?? COLLAPSED_CLUSTER_SIZE) })),
      edges: [...topEdges.values()],
    });
    if (isCancelled()) throw new LayoutCancelled();

    const layout: ViewLayout = { clusters: {}, objects: {} };
    for (const cluster of view.clusters) {
      const pos = top.positions[cluster.id] ?? { x: 0, y: 0 };
      const size = sizes.get(cluster.id) ?? COLLAPSED_CLUSTER_SIZE;
      layout.clusters[cluster.id] = { x: pos.x, y: pos.y, width: size.width, height: size.height };
      const result = inner.get(cluster.id);
      if (result) {
        for (const [id, p] of Object.entries(result.positions)) {
          layout.objects[id] = { x: p.x + GROUP_PADDING.side, y: p.y + GROUP_PADDING.top };
        }
      }
    }
    return layout;
  }
}

/** Bounding box of all cluster boxes (flow coordinates), or null for an empty layout. */
export function layoutBounds(layout: ViewLayout): Box | null {
  const boxes = Object.values(layout.clusters);
  if (boxes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
