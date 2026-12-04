import { createContext, memo, useContext } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { LineageNodeType, ParseStatus } from '@noesis/shared';
import { clusterLabel } from '../model';
import type { ClusterFlowNode, GroupFlowNode, ObjectFlowNode } from '../flow';

export interface NodeActions {
  toggleCluster(key: string): void;
}

export const NodeActionsContext = createContext<NodeActions>({ toggleCluster: () => undefined });

export const TYPE_ACCENT: Record<LineageNodeType, string> = {
  table: 'border-l-chart-1',
  view: 'border-l-chart-3',
  procedure: 'border-l-chart-2',
  function: 'border-l-chart-5',
  external: 'border-l-input border-dashed',
};

export const STATUS_BADGE: Record<ParseStatus, string> = {
  ok: 'bg-success/10 text-success',
  partial: 'bg-warning/10 text-warning',
  failed: 'bg-danger/10 text-danger',
};

const handleStyle = { opacity: 0, pointerEvents: 'none' as const };

function ObjectNodeView({ data, selected }: NodeProps<ObjectFlowNode>) {
  return (
    <div
      title={`${data.schema}.${data.label}`}
      className={[
        'h-14 w-52 overflow-hidden rounded-md border border-l-4 bg-card px-2 py-1 text-left shadow-sm',
        TYPE_ACCENT[data.objectType],
        selected
          ? 'border-primary ring-2 ring-ring'
          : 'border-border',
      ].join(' ')}
    >
      <Handle type="target" position={Position.Left} isConnectable={false} style={handleStyle} />
      <div className="truncate text-sm font-medium text-foreground">{data.label}</div>
      <div className="flex items-center gap-1 truncate text-xs text-muted-foreground">
        <span className="truncate">
          {data.schema} · {data.objectType}
        </span>
        {data.status !== null && data.status !== 'ok' ? (
          <span className={`rounded px-1 text-[10px] font-semibold ${STATUS_BADGE[data.status]}`}>
            {data.status}
          </span>
        ) : null}
      </div>
      <Handle type="source" position={Position.Right} isConnectable={false} style={handleStyle} />
    </div>
  );
}

function ClusterNodeView({ data }: NodeProps<ClusterFlowNode>) {
  const { toggleCluster } = useContext(NodeActionsContext);
  const { statusCounts } = data;
  return (
    <div className="h-full w-full rounded-lg border-2 border-input bg-muted p-2 shadow-sm">
      <Handle type="target" position={Position.Left} isConnectable={false} style={handleStyle} />
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold text-foreground" title={clusterLabel(data.clusterKey)}>
          {clusterLabel(data.clusterKey)}
        </span>
        <button
          type="button"
          onClick={() => toggleCluster(data.clusterKey)}
          aria-label={`Expand schema ${clusterLabel(data.clusterKey)} (${data.total} objects)`}
          className="nodrag nopan rounded border border-input px-2 py-0.5 text-xs text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          Expand
        </button>
      </div>
      <div className="mt-1 text-xs text-muted-foreground">
        {data.total.toLocaleString('en-US')} {data.total === 1 ? 'object' : 'objects'}
        {statusCounts.partial + statusCounts.failed > 0
          ? ` · ${statusCounts.partial} partial, ${statusCounts.failed} failed`
          : ''}
      </div>
      <Handle type="source" position={Position.Right} isConnectable={false} style={handleStyle} />
    </div>
  );
}

function GroupNodeView({ data }: NodeProps<GroupFlowNode>) {
  const { toggleCluster } = useContext(NodeActionsContext);
  return (
    <div className="h-full w-full rounded-lg border border-dashed border-input bg-muted/60">
      <Handle type="target" position={Position.Left} isConnectable={false} style={handleStyle} />
      <Handle type="source" position={Position.Right} isConnectable={false} style={handleStyle} />
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <span className="truncate text-sm font-semibold text-foreground" title={clusterLabel(data.clusterKey)}>
          {clusterLabel(data.clusterKey)}
          <span className="ml-2 font-normal text-muted-foreground">
            {data.shown === data.total ? data.total : `${data.shown} of ${data.total}`}
          </span>
        </span>
        <button
          type="button"
          onClick={() => toggleCluster(data.clusterKey)}
          aria-label={`Collapse schema ${clusterLabel(data.clusterKey)}`}
          className="nodrag nopan rounded border border-input px-2 py-0.5 text-xs text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          Collapse
        </button>
      </div>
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
