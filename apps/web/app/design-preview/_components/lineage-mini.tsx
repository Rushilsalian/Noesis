import type { CSSProperties, ReactNode } from 'react';
import styles from './preview.module.css';
import type { DirectionTokens } from './types';

type Kind = 'table' | 'procedure' | 'view';

interface GraphNode {
  id: string;
  label: string;
  kind: Kind;
  x: number;
  y: number;
}

const W = 168;
const H = 46;

const NODES: readonly GraphNode[] = [
  { id: 'customer', label: 'dbo.Customer', kind: 'table', x: 16, y: 24 },
  { id: 'orders', label: 'dbo.SalesOrder', kind: 'table', x: 16, y: 122 },
  { id: 'product', label: 'dbo.Product', kind: 'table', x: 16, y: 220 },
  { id: 'proc', label: 'usp_PostInvoice', kind: 'procedure', x: 212, y: 122 },
  { id: 'invoice', label: 'dbo.Invoice', kind: 'table', x: 408, y: 60 },
  { id: 'revenue', label: 'rpt.vw_Revenue', kind: 'view', x: 408, y: 196 },
];

const EDGES: readonly { from: string; to: string; active: boolean }[] = [
  { from: 'customer', to: 'proc', active: true },
  { from: 'orders', to: 'proc', active: true },
  { from: 'proc', to: 'invoice', active: true },
  { from: 'invoice', to: 'revenue', active: false },
  { from: 'product', to: 'revenue', active: false },
];

const KIND_VAR: Record<Kind, string> = {
  table: 'var(--dp-cat-1)',
  procedure: 'var(--dp-cat-2)',
  view: 'var(--dp-cat-3)',
};

const KIND_LABEL: Record<Kind, string> = { table: 'Table', procedure: 'Procedure', view: 'View' };

function byId(id: string): GraphNode {
  const n = NODES.find((x) => x.id === id);
  if (!n) throw new Error(`unknown node ${id}`);
  return n;
}

function edgePath(a: GraphNode, b: GraphNode): string {
  const x1 = a.x + W;
  const y1 = a.y + H / 2;
  const x2 = b.x - 6;
  const y2 = b.y + H / 2;
  const mid = (x1 + x2) / 2;
  return `M${x1} ${y1} C${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`;
}

export function LineageMini({ tokens }: { tokens: DirectionTokens }): ReactNode {
  const rx = { rect: tokens.radius.sm, rounded: 8, pill: H / 2 }[tokens.flavour.nodeShape];
  const dot = (v: string): CSSProperties => ({ ['--dot' as string]: v }) as CSSProperties;
  return (
    <>
      <div className={styles.illusBar}>
        <span className={styles.mono}>noesis-lineage · AdventureWorks (sample)</span>
        <span>usp_PostInvoice · reads 2 · writes 1</span>
      </div>
      <svg
        className={styles.graph}
        viewBox="0 0 592 290"
        role="img"
        aria-label="Lineage graph: usp_PostInvoice reads dbo.Customer and dbo.SalesOrder and writes dbo.Invoice, which feeds rpt.vw_Revenue."
      >
        <defs>
          <marker id="dp-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" style={{ fill: 'var(--dp-input)' }} />
          </marker>
          <marker id="dp-arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" style={{ fill: 'var(--dp-primary)' }} />
          </marker>
        </defs>
        {EDGES.map((e) => (
          <path
            key={`${e.from}-${e.to}`}
            d={edgePath(byId(e.from), byId(e.to))}
            className={e.active ? styles.flow : undefined}
            markerEnd={e.active ? 'url(#dp-arrow-active)' : 'url(#dp-arrow)'}
            style={{
              fill: 'none',
              stroke: e.active ? 'var(--dp-primary)' : 'var(--dp-input)',
              strokeWidth: e.active ? 2 : 1.5,
            }}
          />
        ))}
        {NODES.map((n) => {
          const selected = n.id === 'proc';
          return (
            <g key={n.id} className={styles.graphNode} transform={`translate(${n.x} ${n.y})`}>
              {selected ? (
                <rect
                  x={-4}
                  y={-4}
                  width={W + 8}
                  height={H + 8}
                  rx={rx + 4}
                  style={{ fill: 'color-mix(in oklab, var(--dp-primary) 14%, transparent)' }}
                />
              ) : null}
              <rect
                width={W}
                height={H}
                rx={rx}
                style={{
                  fill: 'var(--dp-surface)',
                  stroke: selected ? 'var(--dp-primary)' : 'var(--dp-input)',
                  strokeWidth: selected ? 2 : 1,
                }}
              />
              <circle cx={rx > 12 ? 20 : 14} cy={H / 2} r={5} style={{ fill: KIND_VAR[n.kind] }} />
              <text
                x={rx > 12 ? 32 : 26}
                y={19}
                style={{ fill: 'var(--dp-foreground)', fontFamily: 'var(--dp-font-mono)', fontSize: 12, fontWeight: 500 }}
              >
                {n.label}
              </text>
              <text
                x={rx > 12 ? 32 : 26}
                y={35}
                style={{ fill: 'var(--dp-muted-foreground)', fontFamily: 'var(--dp-font-sans)', fontSize: 10.5 }}
              >
                {KIND_LABEL[n.kind]}
                {selected ? ' · selected' : ''}
              </text>
            </g>
          );
        })}
      </svg>
      <div className={styles.legendRow}>
        {(['table', 'procedure', 'view'] as const).map((k) => (
          <span key={k} className={styles.legendItem}>
            <span className={styles.legendDot} style={dot(KIND_VAR[k])} />
            {KIND_LABEL[k]}
          </span>
        ))}
        <span className={styles.legendItem}>
          <span className={styles.legendDot} style={dot('var(--dp-primary)')} />
          Selected data flow
        </span>
      </div>
    </>
  );
}
