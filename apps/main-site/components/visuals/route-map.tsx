'use client';

import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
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
      <g fill="none" strokeWidth={6} strokeLinejoin="round" strokeLinecap="round">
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
                  style={{ fill: on ? r.colour : 'var(--muted)', stroke: 'var(--card)' }}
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
              strokeWidth={22}
              strokeLinecap="round"
              className="mk-route"
              style={{ stroke: lit ? 'var(--foreground)' : 'var(--input)' }}
            />
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              strokeWidth={14}
              strokeLinecap="round"
              className="mk-route"
              style={{ stroke: isSelected ? 'var(--signal)' : 'var(--card)' }}
            />
            <text
              x={lx}
              y={ly}
              textAnchor={anchor}
              dominantBaseline="central"
              className="underline-offset-4 group-hover:underline"
              style={{
                fontSize: map.plates ? 16 : 15,
                fontWeight: lit ? 600 : 400,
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
  const routes = ROUTES.filter((r) => impact.routes.has(r.id));
  const objects = [...impact.stations];

  return (
    <figure className="overflow-hidden rounded-md border border-border bg-card text-foreground">
      <div className="px-3 pt-4 sm:px-5">
        <MapSvg map={WIDE_MAP} selected={selected} onSelect={setPicked} drawIn={picked === null} className="hidden md:block" />
        <MapSvg map={TALL_MAP} selected={selected} onSelect={setPicked} drawIn={picked === null} className="mx-auto max-w-sm pb-2 md:hidden" />
      </div>
      <figcaption className="mt-3 border-t border-border text-small">
        <div className="grid md:min-h-28 md:grid-cols-[1.1fr_1.3fr_1.3fr] md:divide-x md:divide-border">
          <div className="px-4 pt-4 pb-2 sm:px-5 md:pb-4">
            <p aria-live="polite" className="text-pretty">
              {routes.length > 0 ? (
                <>
                  Change <strong className="font-semibold text-signal">{selected}</strong> and you touch{' '}
                  <strong className="font-semibold">{plural(routes.length, 'routine')}</strong> and{' '}
                  <strong className="font-semibold">{plural(objects.length, 'object')}</strong> downstream.
                </>
              ) : (
                <>
                  Nothing on this map reads <strong className="font-semibold text-signal">{selected}</strong>. It is the
                  end of the line.
                </>
              )}
            </p>
            <p className="mt-2 text-caption text-muted-foreground">Select any table. Sample scan.</p>
          </div>
          <Readout title="Routines to review">
            {routes.map((r) => (
              <li key={r.id} className="flex items-center gap-2">
                <span aria-hidden="true" className="h-1.5 w-3 shrink-0" style={{ background: r.colour }} />
                {short(r.id)}
              </li>
            ))}
          </Readout>
          <Readout title="Objects downstream">
            {objects.map((id) => (
              <li key={id}>{short(id)}</li>
            ))}
          </Readout>
        </div>
      </figcaption>
    </figure>
  );
}

function Readout({ title, children }: { title: string; children: ReactNode[] }) {
  return (
    <div className="hidden px-5 py-4 md:block">
      <p className="text-caption text-muted-foreground">{title}</p>
      {children.length > 0 ? (
        <ul className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono text-caption">{children}</ul>
      ) : (
        <p className="mt-1.5">None</p>
      )}
    </div>
  );
}
