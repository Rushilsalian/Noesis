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
  table: 'border-l-sky-500',
  view: 'border-l-violet-500',
  procedure: 'border-l-amber-500',
  function: 'border-l-teal-500',
  external: 'border-l-slate-400 border-dashed',
};

export const STATUS_BADGE: Record<ParseStatus, string> = {
  ok: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200',
  partial: 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200',
  failed: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200',
};

const handleStyle = { opacity: 0, pointerEvents: 'none' as const };

function ObjectNodeView({ data, selected }: NodeProps<ObjectFlowNode>) {
  return (
    <div
      title={`${data.schema}.${data.label}`}
      className={[
        'h-14 w-52 overflow-hidden rounded-md border border-l-4 bg-white px-2 py-1 text-left shadow-sm',
        'dark:bg-slate-900',
        TYPE_ACCENT[data.objectType],
        selected
          ? 'border-indigo-500 ring-2 ring-indigo-500'
          : 'border-slate-300 dark:border-slate-700',
      ].join(' ')}
    >
      <Handle type="target" position={Position.Left} isConnectable={false} style={handleStyle} />
      <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{data.label}</div>
      <div className="flex items-center gap-1 truncate text-xs text-slate-500 dark:text-slate-400">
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
    <div className="h-full w-full rounded-lg border-2 border-slate-400 bg-slate-50 p-2 shadow-sm dark:border-slate-600 dark:bg-slate-800">
      <Handle type="target" position={Position.Left} isConnectable={false} style={handleStyle} />
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100" title={clusterLabel(data.clusterKey)}>
          {clusterLabel(data.clusterKey)}
        </span>
        <button
          type="button"
          onClick={() => toggleCluster(data.clusterKey)}
          aria-label={`Expand schema ${clusterLabel(data.clusterKey)} (${data.total} objects)`}
          className="nodrag nopan rounded border border-slate-400 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Expand
        </button>
      </div>
      <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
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
    <div className="h-full w-full rounded-lg border border-dashed border-slate-400 bg-slate-100/60 dark:border-slate-600 dark:bg-slate-800/40">
      <Handle type="target" position={Position.Left} isConnectable={false} style={handleStyle} />
      <Handle type="source" position={Position.Right} isConnectable={false} style={handleStyle} />
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100" title={clusterLabel(data.clusterKey)}>
          {clusterLabel(data.clusterKey)}
          <span className="ml-2 font-normal text-slate-500 dark:text-slate-400">
            {data.shown === data.total ? data.total : `${data.shown} of ${data.total}`}
          </span>
        </span>
        <button
          type="button"
          onClick={() => toggleCluster(data.clusterKey)}
          aria-label={`Collapse schema ${clusterLabel(data.clusterKey)}`}
          className="nodrag nopan rounded border border-slate-400 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-slate-200 dark:hover:bg-slate-700"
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
