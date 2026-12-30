'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Footprints, Play, Search, Timer, Wrench } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import { NODE_H, pathBetween, type GraphIndex, type GraphLayout } from '../../lib/lineage/graph';
import type { LineageDataset } from '../../lib/lineage/types';
import { CountUp, GameButton } from '../game/fx';
import { PauseButton } from '../game/pause-button';
import { scrollBehavior, useCompact } from '../game/use-compact';
import { useAnimationFrame } from '../game/use-frame';
import { KIND_META, splitName } from './lineage-graph';
import { bezier, edgePath, type Pos } from './spill-board';

export const HUNT_SECONDS = 75;

export interface HuntOutcome {
  readonly fixed: boolean;
  readonly timeLeft: number;
  readonly moves: number;
  readonly wrongFixes: number;
}

/**
 * The detective starts at the broken report and walks upstream, one edge at a time. Each module
 * visited shows its extracted business rules; at the culprit, the faulty rule must be repaired.
 */
export function HuntBoard({
  dataset,
  index,
  layout,
  onDone,
}: {
  dataset: LineageDataset;
  index: GraphIndex;
  layout: GraphLayout;
  onDone: (o: HuntOutcome) => void;
}) {
  const hunt = dataset.hunt;
  const { nodeW } = layout;
  const compact = useCompact();
  const map = useRef<SVGSVGElement>(null);
  const pos = useMemo(() => new Map(layout.nodes.map((n) => [n.node.id, { x: n.x, y: n.y }] as const)), [layout]);
  const [at, setAt] = useState(hunt.start);
  const [trail, setTrail] = useState<string[]>([hunt.start]);
  const [timeLeft, setTimeLeft] = useState(HUNT_SECONDS);
  const [wrong, setWrong] = useState(0);
  const [shake, setShake] = useState(0);
  const [fixed, setFixed] = useState(false);
  const [done, setDone] = useState(false);
  const [flow, setFlow] = useState(0);
  // The clock starts with the Start button or the first move.
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [rejected, setRejected] = useState<string | null>(null);

  const running = started && !fixed && timeLeft > 0;
  const frame = useCallback(
    (dt: number) => {
      if (running) setTimeLeft((t) => Math.max(0, t - dt));
      setFlow((f) => (f + dt * 0.45) % 1);
    },
    [running],
  );
  useAnimationFrame(frame, !done && !paused);

  useEffect(() => {
    if (done || (!fixed && timeLeft > 0)) return;
    const t = window.setTimeout(() => {
      setDone(true);
      onDone({ fixed, timeLeft: Math.round(timeLeft), moves: trail.length - 1, wrongFixes: wrong });
    }, fixed ? 2600 : 600);
    return () => window.clearTimeout(t);
  }, [fixed, timeLeft, done, onDone, trail.length, wrong]);

  // The portrait map is taller than a phone: keep the detective in view, above the evidence sheet.
  useEffect(() => {
    const y = layout.nodes.find((n) => n.node.id === at)?.y;
    if (!started || !compact || y === undefined || !map.current) return;
    const box = map.current.getBoundingClientRect();
    const node = window.scrollY + box.top + (y / layout.height) * box.height;
    window.scrollTo({ top: node - window.innerHeight * 0.4, behavior: scrollBehavior() });
  }, [at, compact, layout, started]);

  // Moves: one hop upstream, or one step back along the trail.
  const upstreamOf = (id: string) => (index.in.get(id) ?? []).filter((e) => e.kind !== 'fk').map((e) => e.from);
  const moves = new Set(upstreamOf(at));
  const back = trail.length > 1 ? trail[trail.length - 2] : undefined;
  if (back) moves.add(back);

  const move = (id: string) => {
    if (!moves.has(id) || fixed || timeLeft <= 0) return;
    setStarted(true);
    setAt(id);
    setTrail((t) => (id === back ? t.slice(0, -1) : [...t, id]));
  };

  const node = index.nodes.get(at);
  const atCulprit = at === hunt.culprit;
  const repaired = useMemo(() => (fixed ? pathBetween(index, hunt.culprit, hunt.start) : []), [fixed, index, hunt]);
  const repairedEdges = new Set(repaired.slice(1).map((id, i) => `${repaired[i]}>${id}`));

  const pick = (chip: string) => {
    if (fixed) return;
    if (chip === hunt.rule.correct) setFixed(true);
    else {
      setRejected(chip);
      setWrong((w) => w + 1);
      setTimeLeft((t) => Math.max(0, t - 8));
      setShake((n) => n + 1);
    }
  };

  const det = pos.get(at) as Pos;
  const [before, after] = hunt.rule.template.split('___') as [string, string | undefined];
  const pct = fixed ? 100 : hunt.brokenPct;

  return (
    <div className="flex flex-col gap-3">
      <div className="pn-panel sticky top-2 z-20 flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 lg:static lg:gap-x-6 lg:px-4 lg:py-2.5">
        <span className="flex items-center gap-2 font-mono text-body font-bold tabular-nums">
          <Timer className={cn('size-5', timeLeft < 15 && !fixed ? 'pn-blink text-danger' : 'text-warning')} aria-hidden />
          {Math.ceil(timeLeft)}s
        </span>
        <span className="flex items-center gap-2">
          <Footprints className="size-4 text-primary" aria-hidden />
          <span className="pn-label text-muted-foreground">Hops</span>
          <span className="font-mono font-bold">{trail.length - 1}</span>
        </span>
        {!started ? (
          <GameButton variant="success" className="px-3 py-1.5 text-caption" onClick={() => setStarted(true)}>
            <Play className="size-4 fill-current" aria-hidden /> Start round
          </GameButton>
        ) : null}
        {running ? <PauseButton paused={paused} onToggle={() => setPaused((p) => !p)} /> : null}
        <span className="text-caption text-muted-foreground lg:ml-auto lg:text-small">{started ? 'Pulsing nodes are one hop away.' : 'Read the brief, then start the clock.'}<span className="hidden lg:inline"> Walk the data back to its source.</span></span>
      </div>

      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="pn-panel relative overflow-hidden p-1 sm:p-2">
          <svg viewBox={`0 0 ${layout.width} ${layout.height}`} ref={map} className="mx-auto block w-full max-w-[30rem] overflow-visible touch-manipulation select-none lg:max-w-none" role="group" aria-label="Detective map">
            {dataset.edges
              .filter((e) => e.kind !== 'fk')
              .map((e) => {
                const a = pos.get(e.from);
                const b = pos.get(e.to);
                if (!a || !b) return null;
                const key = `${e.from}>${e.to}`;
                const onTrail = trail.some((id, i) => i > 0 && trail[i - 1] === e.to && id === e.from);
                const healed = repairedEdges.has(key);
                return (
                  <g key={key}>
                    <path
                      d={edgePath(a, b, nodeW)}
                      fill="none"
                      strokeWidth={healed || onTrail ? 2.6 : 1.3}
                      className={healed ? 'pn-edge-flow stroke-success' : onTrail ? 'stroke-warning' : 'stroke-input'}
                    />
                    {healed
                      ? [0, 0.33, 0.66].map((o) => {
                          const p = bezier(a, b, (flow + o) % 1, nodeW);
                          return <circle key={o} cx={p.x} cy={p.y} r={4.5} className="fill-success" />;
                        })
                      : null}
                  </g>
                );
              })}

            {layout.nodes.map(({ node: n, x, y }) => {
              const [schema, name] = splitName(n.id);
              const canMove = moves.has(n.id) && !fixed && timeLeft > 0;
              const visited = trail.includes(n.id);
              const isStart = n.id === hunt.start;
              return (
                <g
                  key={n.id}
                  transform={`translate(${x},${y})`}
                  role={canMove ? 'button' : undefined}
                  tabIndex={canMove ? 0 : undefined}
                  aria-label={canMove ? `Move to ${n.id}` : undefined}
                  onClick={() => move(n.id)}
                  onKeyDown={(ev) => {
                    if (canMove && (ev.key === 'Enter' || ev.key === ' ')) {
                      ev.preventDefault();
                      move(n.id);
                    }
                  }}
                  className={cn(canMove ? 'cursor-pointer' : 'cursor-default', !canMove && !visited && 'opacity-45')}
                >
                  <title>{n.id}</title>
                  {canMove ? <rect x={-5} y={-5} width={nodeW + 10} height={NODE_H + 10} rx={10} className="pn-pulse fill-none stroke-primary" strokeWidth={2} /> : null}
                  <rect
                    width={nodeW}
                    height={NODE_H}
                    rx={7}
                    strokeWidth={visited ? 2 : 1.2}
                    className={cn(
                      fixed && repaired.includes(n.id) ? 'fill-success/15 stroke-success' : isStart && !fixed ? 'fill-danger/20 stroke-danger' : visited ? 'fill-warning/10 stroke-warning' : 'fill-card stroke-border',
                    )}
                  />
                  <rect width={5} height={NODE_H} rx={2} className={KIND_META[n.kind].bar} />
                  <text x={14} y={17} className="fill-muted-foreground font-mono text-[10px]">
                    {schema ? `${schema}.` : ''}
                  </text>
                  <text x={14} y={34} className="fill-foreground font-mono text-[11px] font-semibold lg:text-[12.5px]">
                    {name.length > 21 ? `${name.slice(0, 20)}…` : name}
                  </text>
                  {isStart ? (
                    <text x={nodeW / 2} y={-10} textAnchor="middle" className={cn('font-mono text-[10px] font-bold', fixed ? 'fill-success' : 'fill-danger')}>
                      {fixed ? 'NUMBERS FIXED' : 'WRONG NUMBERS'}
                    </text>
                  ) : null}
                </g>
              );
            })}

            {/* The detective */}
            <g style={{ transform: `translate(${det.x + nodeW - (compact ? 14 : 4)}px, ${det.y - 4}px)`, transition: 'transform 0.7s cubic-bezier(0.3, 1.3, 0.5, 1)' }}>
              <g className="pn-bob">
                <circle r={16} className="fill-warning" />
                <circle cx={-2} cy={-2} r={6} fill="none" strokeWidth={2.5} className="stroke-background" />
                <path d="M2.5,2.5 L8,8" strokeWidth={3} strokeLinecap="round" className="stroke-background" />
              </g>
            </g>
          </svg>
        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-3">
          {/* The broken dashboard */}
          <div className={cn('pn-panel order-first flex items-center justify-between gap-4 p-3.5 lg:order-none lg:block lg:p-4', fixed ? 'pn-ring-success' : 'pn-ring-danger')}>
            <div className="min-w-0">
              <p className="pn-label truncate text-muted-foreground">Dashboard · {hunt.start}</p>
              <p className="mt-0.5 text-small font-semibold lg:mt-1">{hunt.kpi}</p>
            </div>
            <div className="shrink-0 text-right lg:text-left">
              <p className={cn('font-mono text-[32px] font-black leading-none lg:mt-1 lg:text-[40px]', fixed ? 'text-success' : 'pn-blink text-danger')}>
                <CountUp value={pct} />%
              </p>
              <div className="mt-1.5 h-2 w-24 overflow-hidden rounded-full bg-muted lg:mt-2 lg:h-2.5 lg:w-full">
                <div className={cn('h-full rounded-full transition-all duration-1000', fixed ? 'bg-success' : 'bg-danger')} style={{ width: `${pct}%` }} />
              </div>
            </div>
          </div>

          {/* Evidence */}
          <div key={shake} className={cn('pn-panel p-4', shake > 0 && 'pn-shake')}>
            <p className="pn-label flex items-center gap-1.5 text-primary">
              <Search className="size-3.5" aria-hidden /> Evidence · {node ? KIND_META[node.kind].label : ''}
            </p>
            <p className="mt-1 break-all font-mono text-small font-bold">{at}</p>
            <p className="mt-1 text-caption text-muted-foreground">{node?.about}</p>
            {node?.parseStatus === 'partial' || node?.parseStatus === 'failed' ? (
              <p className="mt-2 rounded-md border border-warning/40 p-2 font-mono text-caption text-warning">
                {node.parseStatus}: {node.parseIssue}
              </p>
            ) : null}
            {atCulprit ? (
              <div className="mt-3">
                <p className="pn-label flex items-center gap-1.5 text-danger">
                  <Wrench className="size-3.5" aria-hidden /> {fixed ? 'Rule repaired' : 'Suspicious rule: repair it'}
                </p>
                <code className={cn('mt-2 block rounded-md border p-2.5 font-mono text-caption leading-relaxed', fixed ? 'border-success/50 bg-success/10' : 'border-danger/50 bg-danger/10')}>
                  {before}
                  <span className={cn('rounded px-1 font-bold', fixed ? 'bg-success/25 text-success' : 'bg-warning/25 text-warning ring-1 ring-warning')}>
                    {fixed ? hunt.rule.correct : '____'}
                  </span>
                  {after}
                </code>
                {!fixed ? (
                  <div className="mt-3 flex flex-col gap-2">
                    {hunt.rule.options.map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => pick(o)}
                        className="rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-left font-mono text-caption transition-transform hover:-translate-y-0.5 hover:border-primary"
                      >
                        {o}
                      </button>
                    ))}
                    {rejected ? (
                      <p role="status" className="rounded-md border border-warning/40 p-2 text-caption">
                        <span className="font-mono font-bold text-warning">{rejected}</span>: {hunt.rule.reasons[rejected]}
                      </p>
                    ) : null}
                    <p className="text-caption text-muted-foreground">Wrong chip: −8 seconds.</p>
                  </div>
                ) : (
                  <p className="pn-pop mt-3 text-small text-success">{hunt.win}</p>
                )}
              </div>
            ) : node?.rules?.length ? (
              <ul className="mt-3 space-y-1.5">
                {node.rules.map((r) => (
                  <li key={r.text} className="rounded-md bg-muted p-2">
                    <span className="pn-label text-muted-foreground">{r.kind}</span>
                    <code className="mt-0.5 block font-mono text-caption">{r.text}</code>
                  </li>
                ))}
                <li className="text-caption text-muted-foreground">Nothing here explains the incident. Keep walking upstream.</li>
              </ul>
            ) : (
              <p className="mt-3 text-caption text-muted-foreground">A table holds data but no logic. Keep walking upstream.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
