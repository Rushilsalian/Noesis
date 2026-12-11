import type { ELK, ElkNode } from 'elkjs/lib/elk-api';
import { FAST_LAYOUT_ABOVE, fastLayout } from './fast-layout';
import type { LayoutRequest, LayoutResult } from './types';

/** Above this many nodes, trade layout quality for speed. */
const LARGE_GRAPH = 800;

function layoutOptions(nodeCount: number, algorithm: LayoutRequest['algorithm']): Record<string, string> {
  if (algorithm === 'rectpacking') {
    return {
      'elk.algorithm': 'rectpacking',
      'elk.aspectRatio': '1.6',
      'elk.spacing.nodeNode': '24',
      'elk.padding': '[top=0,left=0,bottom=0,right=0]',
    };
  }
  const large = nodeCount > LARGE_GRAPH;
  return {
    'elk.algorithm': 'layered',
    // Only node positions are used (React Flow draws its own edges), so skip the costly orthogonal routing.
    'elk.edgeRouting': 'POLYLINE',
    'elk.direction': 'RIGHT',
    'elk.spacing.nodeNode': '20',
    'elk.layered.spacing.nodeNodeBetweenLayers': '70',
    'elk.spacing.componentComponent': '30',
    'elk.aspectRatio': '1.6',
    'elk.separateConnectedComponents': 'true',
    'elk.layered.nodePlacement.strategy': large ? 'SIMPLE' : 'BRANDES_KOEPF',
    'elk.layered.crossingMinimization.semiInteractive': 'false',
    'elk.layered.thoroughness': large ? '3' : '7',
  };
}

/** Runs an ELK layered layout for a flat graph. Self loops and duplicate edges are dropped. */
export async function runElk(elk: ELK, request: LayoutRequest): Promise<LayoutResult> {
  if (request.nodes.length === 0) return { positions: {}, width: 0, height: 0 };
  // Big views: ELK needs seconds, so use the O(n + e) layered layout.
  if (request.algorithm !== 'rectpacking' && request.nodes.length > FAST_LAYOUT_ABOVE) return fastLayout(request);
  const ids = new Set(request.nodes.map((n) => n.id));
  const seen = new Set<string>();
  const edges: NonNullable<ElkNode['edges']> = [];
  for (const edge of request.edges) {
    if (edge.source === edge.target || !ids.has(edge.source) || !ids.has(edge.target)) continue;
    const pair = `${edge.source}\u0000${edge.target}`;
    if (seen.has(pair)) continue;
    seen.add(pair);
    edges.push({ id: edge.id, sources: [edge.source], targets: [edge.target] });
  }
  const graph: ElkNode = {
    id: 'root',
    layoutOptions: layoutOptions(request.nodes.length, request.algorithm),
    children: request.nodes.map((n) => ({ id: n.id, width: n.width, height: n.height })),
    edges,
  };
  const laid = await elk.layout(graph);
  const positions: LayoutResult['positions'] = {};
  for (const child of laid.children ?? []) {
    positions[child.id] = { x: child.x ?? 0, y: child.y ?? 0 };
  }
  return { positions, width: laid.width ?? 0, height: laid.height ?? 0 };
}
