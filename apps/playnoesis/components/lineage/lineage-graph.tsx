import type { NodeKind } from '../../lib/lineage/types';

export const KIND_META: Record<NodeKind, { label: string; bar: string; dot: string }> = {
  table: { label: 'Table', bar: 'fill-chart-3', dot: 'bg-chart-3' },
  view: { label: 'View', bar: 'fill-chart-1', dot: 'bg-chart-1' },
  procedure: { label: 'Procedure', bar: 'fill-chart-2', dot: 'bg-chart-2' },
  function: { label: 'Function', bar: 'fill-chart-5', dot: 'bg-chart-5' },
  external: { label: 'External', bar: 'fill-chart-4', dot: 'bg-chart-4' },
};

/** Split "[SRV].schema.Object" into ("[SRV].schema", "Object"). */
export function splitName(id: string): [string, string] {
  const i = id.lastIndexOf('.');
  return i < 0 ? ['', id] : [id.slice(0, i), id.slice(i + 1)];
}
