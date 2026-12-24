import { createContext, memo, useContext, type CSSProperties } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { LineageNodeType, ParseStatus } from '@noesis/shared';
import type { DiffNodeStatus } from '../analysis/union';
import { clusterLabel } from '../model';
import type { ClusterFlowNode, GroupFlowNode, ObjectFlowNode } from '../flow';
import {
  MIN_TARGET_PX,
  SUBTEXT_BASE_PX,
  counterScale,
  isCompact,
  nameFontPx,
  showSubtext,
  useZoomStep,
} from '../lod';
import { CircleAlertIcon, OctagonXIcon } from './icons';

export interface NodeActions {
  toggleCluster(key: string): void;
}

export const NodeActionsContext = createContext<NodeActions>({ toggleCluster: () => undefined });

/** Type dot colour (a text label always accompanies it when text is shown). */
export const TYPE_DOT: Record<LineageNodeType, string> = {
  table: 'bg-chart-1',
  view: 'bg-chart-3',
  procedure: 'bg-chart-2',
  function: 'bg-chart-5',
  external: 'bg-muted-foreground',
  trigger: 'bg-chart-4',
  script: 'bg-chart-6',
};

export const STATUS_BADGE: Record<ParseStatus, string> = {
  ok: 'bg-success/10 text-success',
  partial: 'bg-warning/10 text-warning',
  failed: 'bg-danger/10 text-danger',
};

const STATUS_STRIPE: Record<ParseStatus, string> = {
  ok: '',
  partial: 'bg-warning',
  failed: 'bg-danger',
};

/** Diff colouring: frame, compact fill and the text tag (the tag keeps colour from being the only cue). */
export const DIFF_STYLE: Record<DiffNodeStatus, { frame: string; fill: string; tag: string }> = {
  added: { frame: 'border-2 border-success', fill: 'bg-success', tag: 'text-success' },
  removed: { frame: 'border-2 border-danger', fill: 'bg-danger', tag: 'text-danger' },
  changed: { frame: 'border-2 border-warning', fill: 'bg-warning', tag: 'text-warning' },
  unchanged: { frame: 'border border-input opacity-70', fill: '', tag: 'text-muted-foreground' },
};

const handleStyle = { opacity: 0, pointerEvents: 'none' as const };

/** Selected: 2 px primary stroke and a 14% primary halo. */
const SELECTED_FRAME = 'border-2 border-primary shadow-[0_0_0_4px_color-mix(in_oklab,var(--primary)_14%,transparent)]';

function StatusIcon({ status }: { status: ParseStatus | null }) {
  if (status === 'partial') return <CircleAlertIcon className="size-4 shrink-0 text-warning" />;
  if (status === 'failed') return <OctagonXIcon className="size-4 shrink-0 text-danger" />;
  return null;
}

function ObjectNodeView({ data, selected }: NodeProps<ObjectFlowNode>) {
  const zoom = useZoomStep();
  const stripe = data.status !== null ? STATUS_STRIPE[data.status] : '';
  const frame = [
    'relative h-14 w-52 overflow-hidden rounded-sm border bg-card text-left shadow-sm',
    // Scripts are files, not catalog objects: a dashed frame sets them apart from tables and routines.
    // The same frame marks a disabled trigger.
    data.objectType === 'script' || data.disabled === true ? 'border-dashed' : '',
    selected ? SELECTED_FRAME : data.diff !== undefined ? DIFF_STYLE[data.diff].frame : 'border-input',
    data.diff === 'removed' ? 'border-dashed' : '',
  ].join(' ');
  const compactFill =
    data.diff !== undefined && data.diff !== 'unchanged' ? DIFF_STYLE[data.diff].fill : TYPE_DOT[data.objectType];

  if (isCompact(zoom)) {
    // Overview: a type-coloured block, no text. The wrapper's aria-label carries the name.
    return (
      <div title={`${data.schema}.${data.label}`} className={`${frame} ${compactFill}`}>
        <Handle type="target" position={Position.Left} isConnectable={false} style={handleStyle} />
        {stripe !== '' ? <span className={`absolute inset-x-0 bottom-0 h-3 ${stripe}`} /> : null}
        <Handle type="source" position={Position.Right} isConnectable={false} style={handleStyle} />
      </div>
    );
  }

  const nameStyle: CSSProperties = { fontSize: nameFontPx(zoom) };
  const subStyle: CSSProperties = { fontSize: SUBTEXT_BASE_PX };
  return (
    <div title={`${data.schema}.${data.label}`} className={frame}>
      <Handle type="target" position={Position.Left} isConnectable={false} style={handleStyle} />
      {stripe !== '' ? <span className={`absolute inset-x-0 top-0 h-1 ${stripe}`} /> : null}
      <div className="flex h-full flex-col justify-center px-2.5 pt-1">
        <div className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${TYPE_DOT[data.objectType]}`} />
          <span style={nameStyle} className="truncate font-medium leading-tight text-foreground">
            {data.label}
          </span>
          <StatusIcon status={data.status} />
        </div>
        {showSubtext(zoom) ? (
          <div style={subStyle} className="mt-0.5 truncate pl-4 leading-tight text-muted-foreground">
            {data.schema} · {data.objectType}
            {data.disabled === true ? ' · disabled' : ''}
            {data.status !== null && data.status !== 'ok' ? ` · ${data.status}` : ''}
          </div>
        ) : null}
      </div>
      <Handle type="source" position={Position.Right} isConnectable={false} style={handleStyle} />
    </div>
  );
}

/** Label that keeps a constant on-screen size (12 px) while the viewport is zoomed out. */
function ConstantSizeLabel({ zoom, children, title }: { zoom: number; children: string; title: string }) {
  const style: CSSProperties = {
    transform: `scale(${counterScale(zoom)})`,
    transformOrigin: 'bottom left',
    fontSize: 12,
  };
  return (
    <span
      title={title}
      style={style}
      className="pointer-events-none absolute bottom-full left-0 mb-1 whitespace-nowrap rounded-sm bg-card/90 px-1.5 py-0.5 font-semibold leading-tight text-foreground"
    >
      {children}
    </span>
  );
}

/** Collapse/expand control: a >= 24 px on-screen target, rendered only above the LOD threshold. */
function ToggleButton({ zoom, label, text, onClick }: { zoom: number; label: string; text: string; onClick(): void }) {
  const style: CSSProperties = {
    height: MIN_TARGET_PX,
    minWidth: MIN_TARGET_PX,
    transform: `scale(${counterScale(zoom)})`,
    transformOrigin: 'top right',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      style={style}
      className="nodrag nopan inline-flex shrink-0 items-center justify-center rounded-sm border border-input bg-card px-2 text-xs font-medium text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {text}
    </button>
  );
}

function ClusterNodeView({ data }: NodeProps<ClusterFlowNode>) {
  const { toggleCluster } = useContext(NodeActionsContext);
  const zoom = useZoomStep();
  const { statusCounts } = data;
  const label = clusterLabel(data.clusterKey);
  return (
    <div className="relative h-full w-full rounded-sm border-2 border-input bg-muted p-2 shadow-sm">
      <Handle type="target" position={Position.Left} isConnectable={false} style={handleStyle} />
      {isCompact(zoom) ? (
        <ConstantSizeLabel zoom={zoom} title={label}>
          {`${label} (${data.total.toLocaleString('en-US')})`}
        </ConstantSizeLabel>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-semibold text-foreground" title={label}>
              {label}
            </span>
            <ToggleButton
              zoom={zoom}
              text="Expand"
              label={`Expand schema ${label} (${data.total} objects)`}
              onClick={() => toggleCluster(data.clusterKey)}
            />
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {data.total.toLocaleString('en-US')} {data.total === 1 ? 'object' : 'objects'}
            {statusCounts.partial + statusCounts.failed > 0
              ? ` · ${statusCounts.partial} partial, ${statusCounts.failed} failed`
              : ''}
          </div>
        </>
      )}
      <Handle type="source" position={Position.Right} isConnectable={false} style={handleStyle} />
    </div>
  );
}

function GroupNodeView({ data }: NodeProps<GroupFlowNode>) {
  const { toggleCluster } = useContext(NodeActionsContext);
  const zoom = useZoomStep();
  const label = clusterLabel(data.clusterKey);
  const count = data.shown === data.total ? `${data.total}` : `${data.shown} of ${data.total}`;
  return (
    <div className="relative h-full w-full rounded-sm border border-dashed border-input bg-muted/50">
      <Handle type="target" position={Position.Left} isConnectable={false} style={handleStyle} />
      <Handle type="source" position={Position.Right} isConnectable={false} style={handleStyle} />
      {isCompact(zoom) ? (
        <ConstantSizeLabel zoom={zoom} title={label}>
          {`${label} (${count})`}
        </ConstantSizeLabel>
      ) : (
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <span className="truncate text-sm font-semibold text-foreground" title={label}>
            {label}
            <span className="ml-2 font-normal text-muted-foreground">{count}</span>
          </span>
          <ToggleButton
            zoom={zoom}
            text="Collapse"
            label={`Collapse schema ${label}`}
            onClick={() => toggleCluster(data.clusterKey)}
          />
        </div>
      )}
    </div>
  );
}

export const ObjectNodeComponent = memo(ObjectNodeView);
export const ClusterNodeComponent = memo(ClusterNodeView);
export const GroupNodeComponent = memo(GroupNodeView);

export const nodeTypes = {
  object: ObjectNodeComponent,
  cluster: ClusterNodeComponent,
  group: GroupNodeComponent,
};
