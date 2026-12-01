import { MarkerType, type Edge, type Node } from '@xyflow/react';
import type { LineageEdgeKind, LineageNodeType, ParseStatus } from '@noesis/shared';
import type { ViewModel } from './clustering';
import { OBJECT_SIZE, type ViewLayout } from './layout/view-layout';

export type ObjectNodeData = {
  label: string;
  schema: string;
  objectType: LineageNodeType;
  status: ParseStatus | null;
  issueCount: number;
};

export type ClusterNodeData = {
  clusterKey: string;
  total: number;
  shown: number;
  expanded: boolean;
  statusCounts: { ok: number; partial: number; failed: number };
};

export type ObjectFlowNode = Node<ObjectNodeData, 'object'>;
export type ClusterFlowNode = Node<ClusterNodeData, 'cluster'>;
export type GroupFlowNode = Node<ClusterNodeData, 'group'>;
export type LineageFlowNode = ObjectFlowNode | ClusterFlowNode | GroupFlowNode;

export const EDGE_STYLES: Record<LineageEdgeKind, { stroke: string; dash?: string }> = {
  reads: { stroke: '#64748b' },
  writes: { stroke: '#d97706' },
  calls: { stroke: '#4f46e5', dash: '6 3' },
  fk: { stroke: '#059669', dash: '2 3' },
  references: { stroke: '#94a3b8', dash: '4 4' },
};

const AGGREGATED_STROKE = '#94a3b8';

function edgeLabel(kinds: readonly LineageEdgeKind[], count: number): string {
  return `${count} ${count === 1 ? 'edge' : 'edges'} (${kinds.join(', ')})`;
}

/** Pure transform: view model + layout -> React Flow nodes/edges. Parents come before children. */
export function toFlow(
  view: ViewModel,
  layout: ViewLayout,
): { nodes: LineageFlowNode[]; edges: Edge[] } {
  const nodes: LineageFlowNode[] = [];

  for (const cluster of view.clusters) {
    const box = layout.clusters[cluster.id] ?? { x: 0, y: 0, width: 232, height: 84 };
    const data: ClusterNodeData = {
      clusterKey: cluster.key,
      total: cluster.total,
      shown: cluster.shown,
      expanded: cluster.expanded,
      statusCounts: cluster.statusCounts,
    };
    const common = {
      id: cluster.id,
      position: { x: box.x, y: box.y },
      width: box.width,
      height: box.height,
      selectable: false,
      draggable: false,
    };
    if (cluster.expanded) {
      nodes.push({ ...common, type: 'group', data, style: { width: box.width, height: box.height }, zIndex: 0 });
    } else {
      nodes.push({ ...common, type: 'cluster', data, zIndex: 2 });
    }
  }

  for (const obj of view.objects) {
    const position = layout.objects[obj.id] ?? { x: 0, y: 0 };
    nodes.push({
      id: obj.id,
      type: 'object',
      parentId: `cluster:${obj.clusterKey}`,
      position,
      width: OBJECT_SIZE.width,
      height: OBJECT_SIZE.height,
      draggable: false,
      zIndex: 2,
      ariaLabel: `${obj.node.type} ${obj.node.schema}.${obj.node.name}`,
      data: {
        label: obj.node.name,
        schema: obj.node.schema,
        objectType: obj.node.type,
        status: obj.node.parseStatus ?? null,
        issueCount: obj.node.parseIssues?.length ?? 0,
      },
    });
  }

  const edges: Edge[] = view.edges.map((e) => {
    const primary = e.kinds[0] ?? 'reads';
    const style = e.aggregated
      ? { stroke: AGGREGATED_STROKE, strokeWidth: Math.min(1 + Math.log2(e.count) * 0.4, 3) }
      : { stroke: EDGE_STYLES[primary].stroke, strokeDasharray: EDGE_STYLES[primary].dash };
    return {
      id: e.id,
      source: e.from,
      target: e.to,
      type: 'default',
      animated: false,
      focusable: false,
      zIndex: 1,
      ariaLabel: e.aggregated ? edgeLabel(e.kinds, e.count) : `${primary} edge`,
      style,
      markerEnd: { type: MarkerType.ArrowClosed, color: style.stroke, width: 14, height: 14 },
    };
  });

  return { nodes, edges };
}
