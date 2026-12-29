import { memo } from 'react';
import { Position, getSmoothStepPath, type Edge, type EdgeProps } from '@xyflow/react';
import { endMark, type ErLine } from '../er/geometry';
import type { ErRelationship } from '../er/model';

export interface ErEdgeData extends Record<string, unknown> {
  relationship: ErRelationship;
  line: ErLine;
  /** Touches the selected table. */
  active: boolean;
  dimmed: boolean;
}
export type ErFlowEdge = Edge<ErEdgeData, 'er'>;

const POSITION = { left: Position.Left, right: Position.Right } as const;

/** Drawn from the card geometry, not from React Flow handles, so each line meets its column's row. */
function ErEdgeView({ data }: EdgeProps<ErFlowEdge>) {
  if (!data) return null;
  const { relationship: r, line, active, dimmed } = data;
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX: line.child.x,
    sourceY: line.child.y,
    sourcePosition: POSITION[line.child.side],
    targetX: line.parent.x,
    targetY: line.parent.y,
    targetPosition: POSITION[line.parent.side],
    offset: 28,
    borderRadius: 6,
  });
  const style = {
    fill: 'none',
    stroke: active ? 'var(--primary)' : 'var(--muted-foreground)',
    strokeWidth: active ? 2 : 1.25,
  };
  return (
    <g opacity={dimmed ? 0.2 : 1}>
      <path d={path} style={style} strokeDasharray={r.inferred ? '6 4' : undefined} />
      <path d={endMark(line.child, r.childOne ? 'one' : 'many')} style={style} />
      <path d={endMark(line.parent, r.parentOptional ? 'zero-or-one' : 'one')} style={{ ...style, fill: 'var(--background)' }} />
      {r.inferred ? (
        <text
          x={labelX}
          y={labelY - 4}
          textAnchor="middle"
          style={{ fill: 'var(--muted-foreground)', fontSize: 11, stroke: 'var(--background)', strokeWidth: 3, paintOrder: 'stroke' }}
        >
          inferred
        </text>
      ) : null}
    </g>
  );
}

export const ErEdgeComponent = memo(ErEdgeView);
