import type { CSSProperties } from 'react';
import { cn } from '@noesis/ui/lib/cn';
import { heroLineage, type LineageEdgeKind, type LineageNodeType } from './generated';

/** Type dot colours (spec section 4.3). Always paired with a text label in the legend. */
export const NODE_COLOUR: Record<LineageNodeType, string> = {
  table: 'var(--chart-1)',
  procedure: 'var(--chart-2)',
  view: 'var(--chart-3)',
  function: 'var(--chart-5)',
  external: 'var(--muted-foreground)',
};

/** Edge strokes (spec section 4.3). */
export const EDGE_STYLE: Record<LineageEdgeKind, { stroke: string; dash?: string }> = {
  reads: { stroke: 'var(--input)' },
  writes: { stroke: 'var(--chart-2)' },
  calls: { stroke: 'var(--chart-5)', dash: '5 4' },
  fk: { stroke: 'var(--chart-3)', dash: '1.5 3' },
  references: { stroke: 'var(--muted-foreground)', dash: '5 4' },
};

const KINDS = Object.keys(EDGE_STYLE) as LineageEdgeKind[];

/**
 * Static SVG of the hero Lineage subgraph (layout precomputed with ELK from the CLI fixture).
 * Server component: no client JS. Solid edges draw in once and the active path carries a beam;
 * both are CSS (marketing.css) and off under prefers-reduced-motion.
 */
export function LineageGraph({ idPrefix, className }: { idPrefix: string; className?: string }) {
  const g = heroLineage;
  const marker = (k: LineageEdgeKind) => `${idPrefix}-arrow-${k}`;
  return (
    <svg
      viewBox={`0 0 ${g.width} ${g.height}`}
      role="img"
      aria-labelledby={`${idPrefix}-title`}
      className={cn('h-auto w-full', className)}
    >
      <title id={`${idPrefix}-title`}>
        Lineage map from a sample scan: the legacy nightly order batch. Sales.SalesOrderHeader is read by
        usp_ld_stg_ord, which writes legacy.stg_ord_x and legacy.tbl_audit_log; usp_mrg_cust_agg writes
        legacy.tbl_cust_agg.
      </title>
      <defs>
        {KINDS.map((k) => (
          <marker
            key={k}
            id={marker(k)}
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0 0.5 L7 4 L0 7.5 Z" style={{ fill: EDGE_STYLE[k].stroke }} />
          </marker>
        ))}
        <marker
          id={`${idPrefix}-arrow-active`}
          viewBox="0 0 8 8"
          refX="7"
          refY="4"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M0 0.5 L7 4 L0 7.5 Z" style={{ fill: 'var(--primary)' }} />
        </marker>
      </defs>

      <g fill="none" strokeLinejoin="round">
        {g.edges.map((e, i) => {
          const s = EDGE_STYLE[e.kind];
          const solid = !s.dash;
          const style = {
            stroke: e.active ? 'var(--primary)' : s.stroke,
            '--mk-dash': e.length,
            animationDelay: `${120 + i * 45}ms`,
          } as CSSProperties;
          return (
            <path
              key={e.id}
              d={e.d}
              strokeWidth={e.active ? 1.75 : 1.25}
              strokeDasharray={s.dash}
              markerEnd={`url(#${e.active ? `${idPrefix}-arrow-active` : marker(e.kind)})`}
              className={solid ? 'mk-draw' : undefined}
              style={style}
            />
          );
        })}
        {g.edges
          .filter((e) => e.active)
          .map((e, i) => (
            <path
              key={`beam-${e.id}`}
              d={e.d}
              strokeWidth={2.5}
              strokeLinecap="round"
              className="mk-beam"
              style={{ '--mk-dash': e.length, animationDelay: `${1400 + i * 800}ms` } as CSSProperties}
            />
          ))}
      </g>

      <g>
        {g.nodes.map((n) => (
          <g key={n.id}>
            {n.selected ? (
              <rect
                x={n.x - 4}
                y={n.y - 4}
                width={n.w + 8}
                height={n.h + 8}
                rx={5}
                style={{ fill: 'color-mix(in srgb, var(--primary) 14%, transparent)' }}
              />
            ) : null}
            <rect
              x={n.x}
              y={n.y}
              width={n.w}
              height={n.h}
              rx={2}
              strokeWidth={n.selected ? 2 : 1}
              style={{ fill: 'var(--card)', stroke: n.selected ? 'var(--primary)' : 'var(--border)' }}
            />
            <circle cx={n.x + 12} cy={n.y + n.h / 2} r={3.5} style={{ fill: NODE_COLOUR[n.type] }} />
            <text
              x={n.x + 22}
              y={n.y + n.h / 2}
              dominantBaseline="central"
              className="font-mono"
              style={{ fill: 'var(--foreground)', fontSize: 11 }}
            >
              {n.name}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}

/** Legend: type dots and edge kinds, each with a text label. */
export function LineageLegend({ className }: { className?: string }) {
  const types: LineageNodeType[] = ['table', 'view', 'procedure'];
  const edges: LineageEdgeKind[] = ['reads', 'writes', 'calls'];
  return (
    <ul className={cn('flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-caption text-muted-foreground', className)}>
      {types.map((t) => (
        <li key={t} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2 rounded-full" style={{ background: NODE_COLOUR[t] }} />
          {t}
        </li>
      ))}
      {edges.map((k) => (
        <li key={k} className="inline-flex items-center gap-1.5">
          <svg aria-hidden="true" width="18" height="6" viewBox="0 0 18 6">
            <path
              d="M0 3 H18"
              strokeWidth="1.5"
              strokeDasharray={EDGE_STYLE[k].dash}
              style={{ stroke: EDGE_STYLE[k].stroke }}
            />
          </svg>
          {k}
        </li>
      ))}
    </ul>
  );
}
