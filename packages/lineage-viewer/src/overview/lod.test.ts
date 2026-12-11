import { describe, expect, it } from 'vitest';
import {
  CLUSTER_LABEL_MIN_RATIO,
  EDGE_RATIO,
  MAX_CLUSTER_LABELS,
  NODE_LABEL_RATIO,
  lodEquals,
  nodeSize,
  overviewLod,
  visibleClusterLabels,
} from './lod';

describe('overview level of detail', () => {
  it('shows only schema names when the whole graph is in view', () => {
    expect(overviewLod(1)).toEqual({ nodeLabels: false, clusterLabels: true, edges: false });
  });

  it('switches node labels on at the zoom threshold (inclusive) and not before', () => {
    expect(overviewLod(NODE_LABEL_RATIO + 0.001).nodeLabels).toBe(false);
    expect(overviewLod(NODE_LABEL_RATIO).nodeLabels).toBe(true);
    expect(overviewLod(0.01).nodeLabels).toBe(true);
  });

  it('drops schema names once zoomed deep into a schema', () => {
    expect(overviewLod(CLUSTER_LABEL_MIN_RATIO + 0.001).clusterLabels).toBe(true);
    expect(overviewLod(CLUSTER_LABEL_MIN_RATIO).clusterLabels).toBe(false);
  });

  it('draws all edges only when zoomed in far enough', () => {
    expect(overviewLod(EDGE_RATIO + 0.001).edges).toBe(false);
    expect(overviewLod(EDGE_RATIO).edges).toBe(true);
  });

  it('compares states so the camera handler only touches settings on a change', () => {
    expect(lodEquals(overviewLod(1), overviewLod(0.9))).toBe(true);
    expect(lodEquals(overviewLod(1), overviewLod(0.1))).toBe(false);
  });

  it('keeps only on-screen cluster labels, biggest first, capped', () => {
    const labels = [
      { key: 'a', count: 5, x: 10, y: 10 },
      { key: 'b', count: 50, x: 20, y: 20 },
      { key: 'off', count: 999, x: -5, y: 20 },
      { key: 'c', count: 50, x: 30, y: 30 },
    ];
    expect(visibleClusterLabels(labels, 100, 100).map((l) => l.key)).toEqual(['b', 'c', 'a']);
    expect(visibleClusterLabels(labels, 100, 100, 2).map((l) => l.key)).toEqual(['b', 'c']);
    const many = Array.from({ length: 200 }, (_, i) => ({ key: `k${i}`, count: i, x: 1, y: 1 }));
    expect(visibleClusterLabels(many, 10, 10)).toHaveLength(MAX_CLUSTER_LABELS);
  });

  it('makes hubs bigger, within bounds', () => {
    expect(nodeSize(0)).toBeLessThan(nodeSize(10));
    expect(nodeSize(10)).toBeLessThan(nodeSize(1000));
    expect(nodeSize(1_000_000)).toBeLessThanOrEqual(6);
  });
});
