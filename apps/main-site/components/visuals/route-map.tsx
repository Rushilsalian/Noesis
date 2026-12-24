'use client';

import { useMemo, useState, type KeyboardEvent } from 'react';
import { cn } from '@noesis/ui/lib/cn';
import { ROUTES, TALL_MAP, traceImpact, WIDE_MAP, type MapLayout } from './route-map-data';

const HUB = 'Sales.SalesOrderHeader';
const short = (id: string) => id.slice(id.indexOf('.') + 1);
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

function MapSvg({
  map,
  selected,
  onSelect,
  drawIn,
  className,
}: {
  map: MapLayout;
  selected: string;
  onSelect: (id: string) => void;
  /** First view only: reordering paths on selection would replay the animation. */
  drawIn: boolean;
  className?: string;
}) {
  const impact = useMemo(() => traceImpact(selected), [selected]);
  const lines = ROUTES.filter((r) => map.paths[r.id]);
  // Active lines paint last so a muted line never crosses over them.
  const ordered = [...lines].sort((a, b) => Number(impact.routes.has(a.id)) - Number(impact.routes.has(b.id)));

  return (
    <svg
      viewBox={`0 ${map.top} ${map.width} ${map.height}`}
      role="group"
      aria-label="Map of a sample SQL Server scan. Choose a table to see what depends on it."
      className={cn('h-auto w-full', className)}
    >
      <g fill="none" strokeWidth={map.plates ? 9 : 8} strokeLinejoin="round" strokeLinecap="round">
        {ordered.map((r) => (
          <path
            key={r.id}
            d={map.paths[r.id]}
            pathLength={1}
            className={cn('mk-route', drawIn && 'mk-draw')}
            style={{ stroke: impact.routes.has(r.id) ? r.colour : 'var(--border)' }}
          />
        ))}
      </g>
      {map.plates
        ? lines.map((r) => {
            const [x, y] = map.plates![r.id]!;
            const on = impact.routes.has(r.id);
            const w = short(r.id).length * 8.2 + 20;
            return (
              <g key={r.id} aria-hidden="true">
                <rect
                  x={x - w / 2}
                  y={y - 13}
                  width={w}
                  height={26}
                  rx={4}
                  className="mk-route"
                  strokeWidth={3}
                  style={{ fill: on ? r.colour : 'var(--muted)', stroke: 'var(--background)' }}
                />
                <text
                  x={x}
                  y={y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="font-mono"
                  style={{ fontSize: 13, fontWeight: 600, fill: on ? 'var(--background)' : 'var(--muted-foreground)' }}
                >
                  {short(r.id)}
                </text>
              </g>
            );
          })
        : null}
      {map.stations.map((s) => {
        const [x1, y1, x2, y2] = s.at;
        const isSelected = s.id === selected;
        const lit = isSelected || impact.stations.has(s.id);
        const [lx, ly, anchor] = s.label;
        const pick = () => onSelect(s.id);
        const onKeyDown = (e: KeyboardEvent) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          pick();
        };
        return (
          <g
            key={s.id}
            role="button"
            tabIndex={0}
            aria-pressed={isSelected}
            aria-label={`Trace ${s.id}`}
            onClick={pick}
            onKeyDown={onKeyDown}
            className="group cursor-pointer outline-offset-4"
          >
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={44} strokeLinecap="round" />
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              strokeWidth={26}
              strokeLinecap="round"
              className="mk-route"
              style={{ stroke: lit ? 'var(--foreground)' : 'var(--input)' }}
            />
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              strokeWidth={15}
              strokeLinecap="round"
              className="mk-route"
              style={{ stroke: isSelected ? 'var(--signal)' : 'var(--background)' }}
            />
            <text
              x={lx}
              y={ly}
              textAnchor={anchor}
              dominantBaseline="central"
              className="underline-offset-4 group-hover:underline"
              style={{
                fontSize: map.plates ? 16 : 15,
                fontWeight: lit ? 700 : 500,
                fill: lit ? 'var(--foreground)' : 'var(--muted-foreground)',
              }}
            >
              {map.plates ? s.id : short(s.id)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Interactive sample scan: pick a table (station) and the routines and tables it feeds light up. */
export function RouteMap() {
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked ?? HUB;
  const impact = traceImpact(selected);
  const n = impact.routes.size;

  return (
    <figure className="overflow-hidden rounded-lg border-2 border-foreground bg-background text-foreground">
      <div className="px-3 pt-5 sm:px-6 sm:pt-6">
        <MapSvg map={WIDE_MAP} selected={selected} onSelect={setPicked} drawIn={picked === null} className="hidden md:block" />
        <MapSvg map={TALL_MAP} selected={selected} onSelect={setPicked} drawIn={picked === null} className="mx-auto max-w-sm pb-2 md:hidden" />
      </div>
      <figcaption className="mt-4 flex flex-col gap-x-8 gap-y-2 border-t-2 border-foreground px-5 py-4 sm:px-7 md:flex-row md:items-center md:justify-between">
        <p aria-live="polite" className="text-pretty">
          {n > 0 ? (
            <>
              Change <strong className="font-bold">{selected}</strong> and you touch{' '}
              <strong className="font-bold">{plural(n, 'routine')}</strong> and{' '}
              <strong className="font-bold">{plural(impact.stations.size, 'object')}</strong> downstream.
            </>
          ) : (
            <>
              Nothing on this map reads <strong className="font-bold">{selected}</strong>. It is the end of the line.
            </>
          )}
        </p>
        <p className="shrink-0 text-small text-muted-foreground">Tables are stations, routines are lines. Sample scan.</p>
      </figcaption>
    </figure>
  );
}
