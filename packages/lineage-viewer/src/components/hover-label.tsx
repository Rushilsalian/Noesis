import type { LineageNodeType, ParseStatus } from '@noesis/shared';
import { isCompact, useZoomStep } from '../lod';
import { TYPE_DOT } from './nodes';

/** The hovered object and where to show its label, in px relative to the flow container. */
export interface HoverTarget {
  label: string;
  schema: string;
  objectType: LineageNodeType;
  status: ParseStatus | null;
  x: number;
  y: number;
}

interface RectLike {
  left: number;
  top: number;
  width: number;
}

/** Gap (px) between the node's top edge and the label. */
export const HOVER_LABEL_GAP_PX = 6;

/**
 * Anchor point for the label: horizontally centred on the node, just above its top edge, in the
 * container's coordinate space. Measured once on mouse-enter, so nothing re-renders per mouse move.
 */
export function hoverAnchor(node: RectLike, container: Pick<RectLike, 'left' | 'top'>): { x: number; y: number } {
  return {
    x: Math.round(node.left - container.left + node.width / 2),
    y: Math.round(node.top - container.top - HOVER_LABEL_GAP_PX),
  };
}

/**
 * Below the LOD threshold objects are unlabelled blocks; this shows the hovered one's name in
 * screen space (constant size, above every node). Render it as a child of <ReactFlow> so it reads
 * the zoom from the flow store; it disappears as soon as the view zooms in past the threshold.
 */
export function CompactHoverLabel({ target }: { target: HoverTarget | null }) {
  const zoom = useZoomStep();
  if (target === null || !isCompact(zoom)) return null;
  return (
    <div
      role="tooltip"
      data-testid="compact-hover-label"
      style={{ left: target.x, top: target.y, zIndex: 10 }}
      className="pointer-events-none absolute max-w-80 -translate-x-1/2 -translate-y-full rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md"
    >
      <div className="flex items-center gap-1.5">
        <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${TYPE_DOT[target.objectType]}`} />
        <span className="truncate font-medium">{target.label}</span>
      </div>
      <div className="truncate pl-4 text-muted-foreground">
        {target.schema} · {target.objectType}
        {target.status !== null && target.status !== 'ok' ? ` · ${target.status}` : ''}
      </div>
    </div>
  );
}
