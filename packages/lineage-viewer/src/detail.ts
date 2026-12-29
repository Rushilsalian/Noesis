import type { LineageEdge, LineageEdgeKind, LineageNode } from '@noesis/shared';
import type { GraphIndex } from './model';

export interface RelatedItem {
  /** Id of the other end of the edge. */
  id: string;
  label: string;
  edgeId: string;
  columns: readonly string[];
  /** Extra context, for example the table behind a trigger. */
  note?: string;
}

export interface RelationSection {
  key: string;
  label: string;
  items: RelatedItem[];
}

interface SectionSpec {
  key: string;
  label: string;
  kind: LineageEdgeKind;
  /** `out`: this node is `from`; `in`: this node is `to`. */
  direction: 'out' | 'in';
}

const SECTIONS: readonly SectionSpec[] = [
  { key: 'reads', label: 'Reads', kind: 'reads', direction: 'in' },
  { key: 'read-by', label: 'Read by', kind: 'reads', direction: 'out' },
  { key: 'writes', label: 'Writes', kind: 'writes', direction: 'out' },
  { key: 'written-by', label: 'Written by', kind: 'writes', direction: 'in' },
  { key: 'fires', label: 'Triggers', kind: 'fires', direction: 'out' },
  { key: 'fired-by', label: 'Fired by writes to', kind: 'fires', direction: 'in' },
  { key: 'calls', label: 'Calls', kind: 'calls', direction: 'out' },
  { key: 'called-by', label: 'Called by', kind: 'calls', direction: 'in' },
  { key: 'fk-to', label: 'Foreign keys to', kind: 'fk', direction: 'out' },
  { key: 'fk-from', label: 'Referenced by (foreign key)', kind: 'fk', direction: 'in' },
  { key: 'refs', label: 'Depends on (dependency metadata)', kind: 'references', direction: 'out' },
  { key: 'refd-by', label: 'Depended on by', kind: 'references', direction: 'in' },
];

function triggerNote(index: GraphIndex, node: LineageNode, from: string): string | undefined {
  if (node.trigger === undefined) return undefined;
  const parent = (index.inEdges.get(node.id) ?? []).find((e) => e.kind === 'fires' && e.from !== from)?.from;
  const table = parent !== undefined ? index.nodeById.get(parent) : undefined;
  const on = table !== undefined ? `trigger on ${table.schema}.${table.name}` : 'trigger';
  return node.trigger.enabled ? on : `${on}, disabled`;
}

/** Reads/writes/calls etc. in and out of a node, grouped and sorted. Empty groups are omitted. */
export function describeRelations(index: GraphIndex, nodeId: string): RelationSection[] {
  const out = index.outEdges.get(nodeId) ?? [];
  const inn = index.inEdges.get(nodeId) ?? [];
  const sections: RelationSection[] = [];
  for (const spec of SECTIONS) {
    const edges: readonly LineageEdge[] = spec.direction === 'out' ? out : inn;
    const items: RelatedItem[] = [];
    for (const edge of edges) {
      if (edge.kind !== spec.kind) continue;
      const otherId = spec.direction === 'out' ? edge.to : edge.from;
      const other = index.nodeById.get(otherId);
      const note = other !== undefined ? triggerNote(index, other, nodeId) : undefined;
      items.push({
        id: otherId,
        label: other ? `${other.schema}.${other.name}` : otherId,
        edgeId: edge.id,
        columns: edge.columns ?? [],
        ...(note !== undefined ? { note } : {}),
      });
    }
    if (items.length > 0) {
      items.sort((a, b) => a.label.localeCompare(b.label));
      sections.push({ key: spec.key, label: spec.label, items });
    }
  }
  return sections;
}
