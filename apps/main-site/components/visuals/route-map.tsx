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
      <g fill="none" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round">
        {ordered.map((r) => (
          <path
            key={r.id}
            d={map.paths[r.id]}
            pathLength={1}
            className={cn('mk-route', drawIn && 'mk-draw')}
            style={{ stroke: impact.routes.has(r.id) ? r.colour : 'var(--border)' }}
          />
        ))}
        {ordered
          .filter((r) => impact.routes.has(r.id))
          .map((r) => (
            <path
              key={`${selected}:${r.id}`}
              d={map.paths[r.id]}
              pathLength={1}
              className="mk-pulse"
              style={{ stroke: 'var(--foreground)', animationDelay: drawIn ? '900ms' : '0ms' }}
            />
          ))}
      </g>
      {map.plates
        ? lines.map((r) => {
            const [x, y] = map.plates![r.id]!;
            const on = impact.routes.has(r.id);
            const w = short(r.id).length * 7.4 + 20;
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
                  style={{ fontSize: 11.5, fontWeight: 600, fill: on ? 'var(--background)' : 'var(--muted-foreground)' }}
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
              style={{ stroke: isSelected ? 'var(--signal)' : 'var(--background)' }}
            />
            <text
              x={lx}
              y={ly}
              textAnchor={anchor}
              dominantBaseline="central"
              className="underline-offset-4 group-hover:underline"
              style={{
                fontSize: map.plates ? 17.5 : 16,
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

/** Interactive sample scan: pick a table (station) and the report lists what a change to it reaches. */
export function RouteMap() {
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked ?? HUB;
  const impact = traceImpact(selected);
  const routes = ROUTES.filter((r) => impact.routes.has(r.id));

  return (
    <figure className="grid gap-x-10 gap-y-6 text-foreground lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-center">
      <div>
        <MapSvg map={WIDE_MAP} selected={selected} onSelect={setPicked} drawIn={picked === null} className="hidden md:block" />
        <MapSvg map={TALL_MAP} selected={selected} onSelect={setPicked} drawIn={picked === null} className="mx-auto max-w-sm md:hidden" />
      </div>
      <figcaption className="flex flex-col rounded-lg border border-border bg-background lg:min-h-[26rem]">
        <div className="border-b border-border px-4 py-3.5">
          <p className="text-caption text-muted-foreground">If you change</p>
          <p className="mt-0.5 font-mono text-small font-semibold break-all text-signal">{selected}</p>
          <p aria-live="polite" className="mt-2 text-small">
            {routes.length > 0
              ? `${plural(routes.length, 'routine')} and ${plural(impact.stations.size, 'object')} are affected.`
              : 'Nothing on this map reads it.'}
          </p>
        </div>
        <ul className="grid gap-3 px-4 py-3.5 font-mono text-[0.75rem] sm:grid-cols-2 lg:grid-cols-1">
          {routes.map((r) => (
            <li key={r.id} className="grid grid-cols-[0.75rem_1fr] gap-x-2.5">
              <span aria-hidden="true" className="mt-[0.45rem] h-1 w-3" style={{ background: r.colour }} />
              <span>
                {short(r.id)}
                <span className="block text-muted-foreground">
                  {r.type === 'view' ? 'feeds' : 'writes'} {r.feeds.map(short).join(', ')}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-auto border-t border-border px-4 py-3 text-caption text-muted-foreground">
          Sample scan. Select any table on the map.
        </p>
      </figcaption>
    </figure>
  );
}
