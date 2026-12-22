import type { LineageGraph } from '@noesis/shared';
import { layoutCacheKey, type LayoutCache } from '../layout-cache';
import type { LayoutRequest, LayoutResult } from '../layout/types';
import { iterationsFor, type ForceLayoutInput } from './force-layout';
import {
  MAX_OVERVIEW_CLUSTERS,
  buildClusterEdges,
  buildOverviewModel,
  clusterBoxSide,
  clusterEdgePairs,
  discsFromBoxes,
  seedPositions,
  type ClusterDisc,
  type OverviewModel,
} from './model';

export interface OverviewDeps {
  graph: LineageGraph;
  /** sha-256 of the graph file (or a content hash); part of every cache key. */
  sha: string;
  cache: LayoutCache;
  /** ELK: places the cluster boxes. */
  runBoxes(request: LayoutRequest): Promise<LayoutResult>;
  /** ForceAtlas2 in a worker. Without it the seed layout stays as it is. */
  runForce?: (input: ForceLayoutInput) => Promise<Float32Array>;
  /** Called by dispose() so a running ForceAtlas2 job is abandoned. */
  cancelForce?: () => void;
  /** Called once refinement is over (or abandoned) so the worker can be released. */
  onIdle?: () => void;
}

export type OverviewStatus = 'layout' | 'ready' | 'error';

export type OverviewEvent =
  | { type: 'boxes' }
  | { type: 'cluster'; clusterIndex: number }
  | { type: 'progress' }
  | { type: 'error'; message: string };

/** Clusters this small keep their spiral seed; ForceAtlas2 adds nothing. */
export const MIN_FORCE_CLUSTER = 4;

function isBoxes(value: unknown, keys: readonly string[]): value is Record<string, { x: number; y: number }> {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, { x?: unknown; y?: unknown } | undefined>;
  return keys.every((k) => typeof record[k]?.x === 'number' && typeof record[k]?.y === 'number');
}

/**
 * Computes and holds the overview layout: ELK places one box per schema super-node, then each box
 * is filled by ForceAtlas2 (starting from a spiral, so something is drawable at once). Results are
 * cached by graph sha and cluster. A plain class so it can be driven (and tested) without React.
 */
export class OverviewStore {
  readonly model: OverviewModel;
  /** Unit-disc position (x, y) of every node, indexed like `graph.nodes`. */
  readonly local: Float32Array;
  status: OverviewStatus = 'layout';
  errorMessage = '';
  discs: Map<string, ClusterDisc> | null = null;
  refined = 0;
  refinable = 0;
  cacheHits = 0;

  private readonly listeners = new Set<(event: OverviewEvent) => void>();
  private disposed = false;
  private started = false;
  private paused = false;
  private waiters: (() => void)[] = [];

  constructor(private readonly deps: OverviewDeps) {
    this.model = buildOverviewModel(deps.graph, MAX_OVERVIEW_CLUSTERS);
    this.local = new Float32Array(deps.graph.nodes.length * 2);
    for (const cluster of this.model.clusters) this.applyLocal(cluster.members, seedPositions(cluster.members.length));
  }

  subscribe(listener: (event: OverviewEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: OverviewEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  private applyLocal(members: Int32Array, positions: Float32Array): void {
    members.forEach((nodeIndex, i) => {
      this.local[2 * nodeIndex] = positions[2 * i] ?? 0;
      this.local[2 * nodeIndex + 1] = positions[2 * i + 1] ?? 0;
    });
  }

  /** Holds back refinement (between clusters) while the overview is not on screen, so detail mode gets the CPU. */
  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
    const waiting = this.waiters;
    this.waiters = [];
    for (const wake of waiting) wake();
  }

  get isPaused(): boolean {
    return this.paused;
  }

  dispose(): void {
    this.disposed = true;
    this.resume();
    this.listeners.clear();
    this.deps.cancelForce?.();
  }

  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    try {
      await this.layBoxes();
      if (this.disposed) return;
      this.status = 'ready';
      this.emit({ type: 'boxes' });
      await this.refine();
      this.deps.onIdle?.();
    } catch (error) {
      if (this.disposed) return;
      this.deps.onIdle?.();
      this.status = 'error';
      this.errorMessage = error instanceof Error ? error.message : 'The overview layout failed';
      this.emit({ type: 'error', message: this.errorMessage });
    }
  }

  private async layBoxes(): Promise<void> {
    const { graph, sha, cache } = this.deps;
    const clusters = this.model.clusters;
    const key = layoutCacheKey(sha, 'ov-boxes2', String(clusters.length));
    const cached = await cache.get(key);
    const keys = clusters.map((c) => c.key);
    if (isBoxes(cached, keys)) {
      this.cacheHits++;
      this.discs = discsFromBoxes(clusters, cached);
      return;
    }
    const result = await this.deps.runBoxes({
      nodes: clusters.map((c) => ({ id: c.key, width: clusterBoxSide(c.count), height: clusterBoxSide(c.count) })),
      // Rectangle packing keeps hundreds of schemas compact; the dense cross-schema mesh has no useful direction.
      algorithm: 'rectpacking',
      edges: buildClusterEdges(graph, this.model).map((e, i) => ({ id: `e${i}`, source: e.source, target: e.target })),
    });
    if (this.disposed) return;
    await cache.put(key, result.positions);
    this.discs = discsFromBoxes(clusters, result.positions);
  }

  private async refine(): Promise<void> {
    const { runForce, cache, sha, graph } = this.deps;
    if (!runForce) return;
    const pairs = clusterEdgePairs(graph, this.model);
    const order = this.model.clusters
      .map((cluster, index) => ({ cluster, index }))
      .filter(({ cluster, index }) => cluster.count >= MIN_FORCE_CLUSTER && (pairs[index]?.length ?? 0) > 0)
      .sort((a, b) => b.cluster.count - a.cluster.count);
    this.refinable = order.length;
    this.emit({ type: 'progress' });
    for (const { cluster, index } of order) {
      while (this.paused && !this.disposed) await new Promise<void>((resolve) => this.waiters.push(resolve));
      if (this.disposed) return;
      const iterations = iterationsFor(cluster.count);
      const key = layoutCacheKey(sha, 'ov-force2', cluster.key, String(cluster.count), String(iterations));
      let positions: Float32Array;
      try {
        const cached = await cache.get(key);
        if (cached instanceof Float32Array && cached.length === cluster.count * 2) {
          positions = cached;
          this.cacheHits++;
        } else {
          positions = await runForce({
            nodeCount: cluster.count,
            edges: pairs[index] ?? new Uint32Array(0),
            seed: seedPositions(cluster.count),
            iterations,
          });
          if (this.disposed) return;
          await cache.put(key, positions);
        }
      } catch {
        // The overview is already drawn from seed positions: keep this cluster's and carry on.
        if (this.disposed) return;
        continue;
      }
      this.applyLocal(cluster.members, positions);
      this.refined++;
      this.emit({ type: 'cluster', clusterIndex: index });
      this.emit({ type: 'progress' });
    }
  }
}
