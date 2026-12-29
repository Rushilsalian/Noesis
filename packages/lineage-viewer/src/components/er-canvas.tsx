import {
  Background,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewportStore,
  type OnNodesChange,
  type Rect,
} from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@noesis/ui/components/button';
import type { DiffNodeStatus } from '../analysis/union';
import { CARD_WIDTH, buildCard, lineFor } from '../er/geometry';
import { ER_MAX_HOPS, ER_MAX_TABLES, relationshipsByTable, type ErScope } from '../er/model';
import { useErLayout } from '../er/use-er-layout';
import type { ErState } from '../er/use-er-state';
import { getSharedLayoutCache } from '../layout-cache';
import type { LayoutEngine, LayoutRequest, LayoutResult } from '../layout/types';
import { ErEdgeComponent, type ErFlowEdge } from './er-edge';
import { ErCardContext, ErTableNodeComponent, type ErCardActions, type ErTableNode } from './er-table-node';
import { StatePanel } from './state-panel';

const nodeTypes = { erTable: ErTableNodeComponent };
const edgeTypes = { er: ErEdgeComponent };
const count = (n: number, one: string, many: string): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const ALL = '\u0000all';

export interface ErCanvasProps {
  er: ErState;
  sha: string;
  createEngine: () => LayoutEngine;
  selectedId: string | null;
  onSelect(id: string | null): void;
  /** Centres this table once it is laid out; a new `n` repeats the jump. */
  jump: { id: string; n: number } | null;
  exporting: boolean;
  /** The drawn area, or null while there is nothing to export. */
  onBounds(bounds: Rect | null): void;
  onResetFilters(): void;
  diffStatus: ReadonlyMap<string, DiffNodeStatus> | undefined;
}

function scopeKey(scope: ErScope): string {
  return scope.kind === 'all' ? 'all' : scope.kind === 'schema' ? `schema:${scope.schema}` : `table:${scope.id}:${scope.hops}`;
}

function ErCanvasInner({
  er,
  sha,
  createEngine,
  selectedId,
  onSelect,
  jump,
  exporting,
  onBounds,
  onResetFilters,
  diffStatus,
}: ErCanvasProps) {
  const { model, selection, scope, expanded } = er;
  const [attempt, setAttempt] = useState(0);
  const { fitView } = useReactFlow();
  const paneReady = useViewportStore((s) => s.width > 0 && s.height > 0);

  const byTable = useMemo(() => relationshipsByTable(er.relationships), [er.relationships]);
  const cards = useMemo(
    () => new Map(selection.tables.map((t) => [t.id, buildCard(t, byTable.get(t.id) ?? [], expanded.has(t.id))])),
    [selection.tables, byTable, expanded],
  );
  const request = useMemo<LayoutRequest>(
    () => ({
      nodes: [...cards.values()].map((c) => ({ id: c.id, width: CARD_WIDTH, height: c.height })),
      edges: selection.relationships.map((r) => ({ id: r.id, source: r.child, target: r.parent })),
    }),
    [cards, selection.relationships],
  );
  const state = useErLayout(request, sha, createEngine, attempt, getSharedLayoutCache);

  // `state` is a new object on every render; the layout inside it is stable.
  const layout = state.status === 'ready' ? state.layout : null;
  const drawing = useMemo(() => {
    if (layout === null) return null;
    const lines = selection.relationships.flatMap((relationship) => {
      const line = lineFor(relationship, cards, layout);
      return line ? [{ relationship, line }] : [];
    });
    return { cards, layout, lines, tables: selection.tables };
  }, [layout, cards, selection]);
  // Keep the last diagram on screen while a new one is laid out, so the canvas does not flash.
  const [shown, setShown] = useState<typeof drawing>(null);
  if (drawing !== null && drawing !== shown) setShown(drawing);

  const near = useMemo(() => {
    if (selectedId === null || !shown?.cards.has(selectedId)) return null;
    const ids = new Set([selectedId]);
    for (const { relationship: r } of shown.lines) {
      if (r.child === selectedId) ids.add(r.parent);
      if (r.parent === selectedId) ids.add(r.child);
    }
    return ids;
  }, [selectedId, shown]);

  const nodes = useMemo<ErTableNode[]>(
    () =>
      (shown?.tables ?? []).flatMap((t): ErTableNode[] => {
        const card = shown?.cards.get(t.id);
        const position = shown?.layout.positions[t.id];
        if (!card || !position) return [];
        const diff = diffStatus?.get(t.id);
        return [
          {
            id: t.id,
            type: 'erTable',
            position,
            width: CARD_WIDTH,
            height: card.height,
            selected: t.id === selectedId,
            ariaLabel: `${t.schema}.${t.name}, table, ${count(card.total, 'column', 'columns')}`,
            ...(near !== null && !near.has(t.id) ? { className: 'opacity-40' } : {}),
            data: { schema: t.schema, name: t.name, card, ...(diff !== undefined ? { diff } : {}) },
          },
        ];
      }),
    [shown, selectedId, near, diffStatus],
  );
  const edges = useMemo<ErFlowEdge[]>(
    () =>
      (shown?.lines ?? []).map(({ relationship, line }) => {
        const active = near !== null && (relationship.child === selectedId || relationship.parent === selectedId);
        return {
          id: relationship.id,
          type: 'er',
          source: relationship.child,
          target: relationship.parent,
          data: { relationship, line, active, dimmed: near !== null && !active },
        };
      }),
    [shown, near, selectedId],
  );

  useEffect(() => {
    onBounds(drawing ? boundsOf(drawing.layout, drawing.cards) : null);
  }, [drawing, onBounds]);
  useEffect(() => () => onBounds(null), [onBounds]);

  // Fit when the scope changes, and centre a table that was searched for. Expanding a card does neither.
  const fitted = useRef<string | null>(null);
  const jumped = useRef(0);
  const fitKey = `${scopeKey(scope)}|${er.schemas.map(([s]) => s).join('\u0000')}`;
  useEffect(() => {
    if (!drawing || !paneReady) return undefined;
    const target = jump !== null && jump.n !== jumped.current && drawing.cards.has(jump.id) ? jump : null;
    if (target === null && fitted.current === fitKey) return undefined;
    const frame = requestAnimationFrame(() => {
      fitted.current = fitKey;
      if (target !== null) jumped.current = target.n;
      void fitView(
        target !== null ? { nodes: [{ id: target.id }], duration: 250, maxZoom: 1, padding: 0.5 } : { padding: { top: '56px', right: '24px', bottom: '24px', left: '24px' }, maxZoom: 1 },
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [drawing, paneReady, jump, fitKey, fitView]);

  const onNodesChange = useCallback<OnNodesChange<ErTableNode>>(
    (changes) => {
      for (const change of changes) if (change.type === 'select' && change.selected) onSelect(change.id);
    },
    [onSelect],
  );
  const actions = useMemo<ErCardActions>(
    () => ({ toggle: er.toggleExpanded, fullDetail: exporting }),
    [er.toggleExpanded, exporting],
  );

  if (model.tables.length === 0) {
    return (
      <StatePanel title="This scan has no tables to draw" role="status">
        The ER diagram shows tables, their keys and how they relate.
      </StatePanel>
    );
  }

  const focused = scope.kind === 'table' ? model.tableById.get(scope.id) : undefined;
  const picked = selectedId !== null ? model.tableById.get(selectedId) : undefined;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <section aria-label="ER diagram tools" className="flex flex-wrap items-center gap-2 border-b bg-card px-3 py-1.5 text-small">
        {er.schemas.length > 1 || !er.canShowAll ? (
          <label className="flex items-center gap-1.5 text-caption text-muted-foreground">
            Show
            <select
              value={scope.kind === 'schema' ? scope.schema : scope.kind === 'all' ? ALL : ''}
              onChange={(e) => er.setScope(e.target.value === ALL ? null : { kind: 'schema', schema: e.target.value })}
              className="h-7 max-w-60 rounded-md border border-input bg-card px-2 text-sm text-foreground outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {scope.kind === 'table' ? <option value="">Related tables</option> : null}
              {er.canShowAll ? <option value={ALL}>All schemas</option> : null}
              {er.schemas.map(([schema, tables]) => (
                <option key={schema} value={schema}>{`${schema} (${tables})`}</option>
              ))}
            </select>
          </label>
        ) : null}
        <Button
          type="button"
          variant={er.showInferred ? 'secondary' : 'outline'}
          size="sm"
          aria-pressed={er.showInferred}
          disabled={model.inferred.length === 0}
          title="Links guessed from column names and types. They are not declared in the database."
          onClick={() => er.setShowInferred(!er.showInferred)}
        >
          {`Inferred links (${model.inferred.length.toLocaleString('en-US')})`}
        </Button>
        {scope.kind === 'table' ? (
          <>
            <span>
              Related to <strong>{focused ? `${focused.schema}.${focused.name}` : scope.id}</strong>, {count(scope.hops, 'hop', 'hops')}
            </span>
            <Button type="button" variant="outline" size="sm" disabled={scope.hops <= 1} onClick={() => er.setScope({ ...scope, hops: scope.hops - 1 })}>
              Fewer hops
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={scope.hops >= ER_MAX_HOPS} onClick={() => er.setScope({ ...scope, hops: scope.hops + 1 })}>
              More hops
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => er.setScope(null)}>
              Back to all tables
            </Button>
          </>
        ) : null}
        {picked && !(scope.kind === 'table' && scope.id === picked.id) ? (
          <Button type="button" variant="outline" size="sm" onClick={() => er.setScope({ kind: 'table', id: picked.id, hops: 1 })}>
            {`Only tables related to ${picked.name}`}
          </Button>
        ) : null}
        <span role="status" className="text-muted-foreground tabular-nums sm:ml-auto">
          {selection.total > selection.tables.length
            ? `Showing ${selection.tables.length} of ${count(selection.total, 'table', 'tables')}, the best connected ones`
            : count(selection.tables.length, 'table', 'tables')}
          ,{' '}
          {selection.totalRelationships > selection.relationships.length
            ? `${selection.relationships.length.toLocaleString('en-US')} of ${count(selection.totalRelationships, 'relationship', 'relationships')}`
            : count(selection.relationships.length, 'relationship', 'relationships')}
        </span>
        {model.declared.length === 0 ? (
          <p className="w-full text-caption text-muted-foreground">
            No foreign keys are declared between these tables.
            {model.inferred.length > 0 ? ' Dashed links are guessed from column names and types.' : ''}
          </p>
        ) : null}
        {!model.hasKeyData ? (
          <p className="w-full text-caption text-muted-foreground">
            This file has no primary key data. Scans made before noesis-lineage 0.4.0 do not record it.
          </p>
        ) : null}
      </section>
      <div className="relative min-h-0 flex-1">
        <ErCardContext.Provider value={actions}>
          {shown ? (
            <ReactFlow<ErTableNode, ErFlowEdge>
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              onNodeClick={(_event, node) => onSelect(node.id)}
              onPaneClick={() => onSelect(null)}
              nodesDraggable={false}
              nodesConnectable={false}
              edgesFocusable={false}
              deleteKeyCode={null}
              minZoom={0.02}
              maxZoom={2}
              aria-label="ER diagram"
            >
              <Background gap={24} size={1.2} />
              <Controls showInteractive={false} />
              <MiniMap<ErTableNode>
                pannable
                zoomable
                ariaLabel="Diagram overview"
                nodeColor="var(--chart-1)"
                nodeStrokeColor="transparent"
              />
              <Panel
                position="top-left"
                className="hidden rounded-md border bg-card/95 p-2 text-caption text-foreground shadow-sm sm:block"
              >
                <ul aria-label="Relationship legend" className="flex flex-wrap gap-x-3 gap-y-1">
                  <LegendItem label="many" mark="M2,3 L14,9 L2,15 M2,9 H30" />
                  <LegendItem label="one" mark="M7,3 V15 M11,3 V15 M2,9 H30" />
                  <LegendItem label="zero or one" mark="M7,3 V15 M10,9 a4,4 0 1,0 8,0 a4,4 0 1,0 -8,0 M2,9 H10 M18,9 H30" />
                  <LegendItem label="inferred" mark="M2,9 H30" dash="6 4" />
                </ul>
              </Panel>
            </ReactFlow>
          ) : null}
        </ErCardContext.Provider>
        {selection.tables.length === 0 ? (
          <StatePanel title="No tables match the current filters" role="status">
            <Button type="button" variant="outline" onClick={onResetFilters}>
              Reset filters
            </Button>
          </StatePanel>
        ) : state.status === 'error' ? (
          <StatePanel title="The layout could not be computed" role="alert">
            <p>{state.message}</p>
            <Button type="button" variant="outline" className="mt-3" onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </Button>
          </StatePanel>
        ) : !shown ? (
          <StatePanel title={`Laying out ${count(Math.min(selection.total, ER_MAX_TABLES), 'table', 'tables')}...`} role="status" />
        ) : null}
      </div>
    </div>
  );
}

function LegendItem({ label, mark, dash }: { label: string; mark: string; dash?: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <svg width="32" height="18" aria-hidden="true">
        <path d={mark} fill="none" style={{ stroke: 'var(--muted-foreground)' }} strokeWidth="1.5" strokeDasharray={dash} />
      </svg>
      {label}
    </li>
  );
}

/** Extent of the cards, plus room for lines that loop around the outermost ones. */
function boundsOf(layout: LayoutResult, cards: ReadonlyMap<string, { height: number }>): Rect | null {
  let [x1, y1, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [id, card] of cards) {
    const p = layout.positions[id];
    if (!p) continue;
    x1 = Math.min(x1, p.x);
    y1 = Math.min(y1, p.y);
    x2 = Math.max(x2, p.x + CARD_WIDTH);
    y2 = Math.max(y2, p.y + card.height);
  }
  const pad = 40;
  return Number.isFinite(x1) ? { x: x1 - pad, y: y1 - pad, width: x2 - x1 + pad * 2, height: y2 - y1 + pad * 2 } : null;
}

/** Entity-relationship diagram of the graph's tables. It has its own React Flow store and viewport. */
export function ErCanvas(props: ErCanvasProps) {
  return (
    <ReactFlowProvider>
      <ErCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
