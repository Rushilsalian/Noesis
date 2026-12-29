import { MarkerType, type Edge, type Node } from '@xyflow/react';
import type { LineageEdgeKind, LineageNodeType, ParseStatus } from '@noesis/shared';
import type { ViewEdge, ViewModel } from './clustering';
import type { DiffNodeStatus } from './analysis/union';
import { OBJECT_SIZE, type ViewLayout } from './layout/view-layout';

export type ObjectNodeData = {
  label: string;
  schema: string;
  objectType: LineageNodeType;
  status: ParseStatus | null;
  issueCount: number;
  /** A trigger that is switched off. */
  disabled?: boolean;
  /** Set only when comparing two graphs. */
  diff?: DiffNodeStatus;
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

/** Edge strokes are CSS variables so they follow light/dark and survive html-to-image export. */
export const EDGE_STYLES: Record<LineageEdgeKind, { stroke: string; dash?: string }> = {
  reads: { stroke: 'var(--input)' },
  writes: { stroke: 'var(--chart-2)' },
  calls: { stroke: 'var(--chart-5)', dash: '6 3' },
  fk: { stroke: 'var(--chart-3)', dash: '2 3' },
  references: { stroke: 'var(--muted-foreground)', dash: '4 4' },
  fires: { stroke: 'var(--chart-4)', dash: '8 3' },
};

const AGGREGATED_STROKE = 'var(--muted-foreground)';
/** Edge kinds whose selected edges get the flow animation. */
const FLOWING_KINDS: ReadonlySet<LineageEdgeKind> = new Set(['reads', 'writes']);
const DIMMED_OPACITY = 0.12;

function edgeLabel(kinds: readonly LineageEdgeKind[], count: number): string {
  return `${count} ${count === 1 ? 'edge' : 'edges'} (${kinds.join(', ')})`;
}

function statusSuffix(status: ParseStatus | undefined): string {
  return status === 'partial' || status === 'failed' ? `, parse ${status}` : '';
}

export function isBundleEdgeId(id: string): boolean {
  return id.startsWith('bundle:');
}

/** Pure transform: view model + layout -> React Flow nodes. Parents come before children. */
export function toFlowNodes(
  view: ViewModel,
  layout: ViewLayout,
  diffStatus?: ReadonlyMap<string, DiffNodeStatus>,
): LineageFlowNode[] {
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
    const diff = diffStatus?.get(obj.id);
    nodes.push({
      id: obj.id,
      type: 'object',
      parentId: `cluster:${obj.clusterKey}`,
      position,
      width: OBJECT_SIZE.width,
      height: OBJECT_SIZE.height,
      draggable: false,
      zIndex: 2,
      ariaLabel: `${obj.node.type} ${obj.node.schema}.${obj.node.name}${obj.node.trigger?.enabled === false ? ', disabled' : ''}${statusSuffix(obj.node.parseStatus)}${diff !== undefined ? `, ${diff}` : ''}`,
      data: {
        label: obj.node.name,
        schema: obj.node.schema,
        objectType: obj.node.type,
        status: obj.node.parseStatus ?? null,
        issueCount: obj.node.parseIssues?.length ?? 0,
        ...(obj.node.trigger?.enabled === false ? { disabled: true } : {}),
        ...(diff !== undefined ? { diff } : {}),
      },
    });
  }
  return nodes;
}

export interface EdgeOptions {
  /** Individual cross-schema edges to show on top of the bundles (selected/hovered node). */
  revealed?: readonly ViewEdge[];
  /** When set, edges touching this node are highlighted and the rest dimmed. */
  selectedId?: string | null;
}

/** Ids of nodes directly connected to `id` through the given edges. */
export function connectedNodeIds(edges: readonly ViewEdge[], id: string): Set<string> {
  const out = new Set<string>([id]);
  for (const e of edges) {
    if (e.from === id) out.add(e.to);
    else if (e.to === id) out.add(e.from);
  }
  return out;
}

export function toFlowEdges(view: ViewModel, options: EdgeOptions = {}): Edge[] {
  const selectedId = options.selectedId ?? null;
  const all: ViewEdge[] = [...view.edges, ...(options.revealed ?? [])];
  return all.map((e) => {
    const primary = e.kinds[0] ?? 'reads';
    const touches = selectedId !== null && (e.from === selectedId || e.to === selectedId);
    const dimmed = selectedId !== null && !touches;
    const base = isBundleEdgeId(e.id)
      ? {
          stroke: EDGE_STYLES[primary].stroke,
          strokeDasharray: EDGE_STYLES[primary].dash,
          strokeWidth: Math.min(1.5 + Math.log2(e.count) * 0.6, 5),
        }
      : e.aggregated
        ? { stroke: AGGREGATED_STROKE, strokeWidth: Math.min(1 + Math.log2(e.count) * 0.4, 3) }
        : { stroke: EDGE_STYLES[primary].stroke, strokeDasharray: EDGE_STYLES[primary].dash };
    const style = {
      ...base,
      ...(touches ? { strokeWidth: 2.5 } : {}),
      opacity: dimmed ? DIMMED_OPACITY : 1,
    };
    const edge: Edge = {
      id: e.id,
      source: e.from,
      target: e.to,
      type: 'default',
      animated: touches && !e.aggregated && FLOWING_KINDS.has(primary),
      focusable: false,
      // Edges are display-only (no edge handlers). No hit area, so an edge never steals the pointer
      // from a node: highlighted edges are raised above nodes, which would otherwise cause hover flicker.
      interactionWidth: 0,
      zIndex: touches ? 5 : 1,
      ariaLabel: e.aggregated ? edgeLabel(e.kinds, e.count) : `${primary} edge`,
      style,
      markerEnd: { type: MarkerType.ArrowClosed, color: base.stroke, width: 14, height: 14 },
    };
    if (isBundleEdgeId(e.id)) {
      edge.label = `${e.count}`;
      edge.labelStyle = { fontSize: 11, fontWeight: 600, fill: 'var(--foreground)' };
      edge.labelBgStyle = { fill: 'var(--card)', fillOpacity: dimmed ? 0.3 : 0.9 };
      edge.labelBgPadding = [4, 2];
      edge.labelBgBorderRadius = 4;
    }
    return edge;
  });
}

export function toFlow(
  view: ViewModel,
  layout: ViewLayout,
  options: EdgeOptions = {},
): { nodes: LineageFlowNode[]; edges: Edge[] } {
  return { nodes: toFlowNodes(view, layout), edges: toFlowEdges(view, options) };
}
