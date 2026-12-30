'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ban, Clock, Filter, Globe, KeyRound, Lock, ShieldCheck, Swords, type LucideIcon } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import {
  ENEMIES,
  initDefender,
  MODULES,
  placeModule,
  slotPositions,
  slotsFor,
  startWave,
  stepDefender,
  wavesFor,
  type DefenderState,
  type EnemyId,
  type ModuleId,
} from '../../lib/embed/defender';
import { formatInr } from '../../lib/embed/format';
import type { EmbedDataset } from '../../lib/embed/types';
import { GameButton } from '../game/fx';
import { PauseButton } from '../game/pause-button';
import { scrollBehavior, useCompact } from '../game/use-compact';
import { useAnimationFrame } from '../game/use-frame';

const MODULE_ICON: Record<ModuleId, LucideIcon> = {
  'tenant-filter': Filter,
  'signed-token': KeyRound,
  origins: Globe,
  'short-ttl': Clock,
  'read-only': Lock,
  'row-cap': Ban,
};
const MODULE_ORDER: ModuleId[] = ['tenant-filter', 'signed-token', 'origins', 'short-ttl', 'read-only', 'row-cap'];

const TENANT_FILL = ['fill-chart-1', 'fill-chart-2', 'fill-chart-3'];
const TENANT_STROKE = ['stroke-chart-1', 'stroke-chart-2', 'stroke-chart-3'];
const TENANT_BG = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3'];

interface Point {
  readonly x: number;
  readonly y: number;
}

/** Board geometry (SVG units). Rows flow from the database, along the pipe, to one dashboard per customer. */
interface Geometry {
  readonly compact: boolean;
  readonly w: number;
  readonly h: number;
  readonly pipe: readonly [Point, Point];
  readonly slot: number;
  readonly dash: { readonly w: number; readonly h: number; readonly at: readonly Point[] };
  readonly cloud: Point & { readonly rx: number };
  /** How far a branch leaves the splitter in the flow direction before it turns. */
  readonly bend: Point;
}

const WIDE: Geometry = {
  compact: false,
  w: 1000,
  h: 520,
  pipe: [{ x: 170, y: 260 }, { x: 690, y: 260 }],
  slot: 76,
  dash: { w: 200, h: 118, at: [36, 201, 366].map((y) => ({ x: 790, y })) },
  cloud: { x: 250, y: 58, rx: 58 },
  bend: { x: 50, y: 0 },
};
/** Phones and portrait tablets: the same pipe, top to bottom. */
const PORTRAIT: Geometry = {
  compact: true,
  w: 380,
  h: 672,
  pipe: [{ x: 190, y: 122 }, { x: 190, y: 522 }],
  slot: 52,
  dash: { w: 118, h: 92, at: [8, 131, 254].map((x) => ({ x, y: 572 })) },
  cloud: { x: 312, y: 44, rx: 54 },
  bend: { x: 0, y: 26 },
};

const pipeAt = ({ pipe: [a, b] }: Geometry, t: number): Point => ({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
const dashAt = (g: Geometry, i: number): Point => g.dash.at[i] ?? (g.dash.at[0] as Point);
const dashCentre = (g: Geometry, i: number): Point => ({ x: dashAt(g, i).x + g.dash.w / 2, y: dashAt(g, i).y + g.dash.h / 2 });

/** Curve from the splitter to the near edge of a dashboard: start, two controls, end. */
function branch(g: Geometry, dest: number): readonly [Point, Point, Point, Point] {
  const from = g.pipe[1];
  const centre = dashCentre(g, dest);
  const to = g.compact ? { x: centre.x, y: dashAt(g, dest).y } : { x: dashAt(g, dest).x, y: centre.y };
  return [from, { x: from.x + g.bend.x, y: from.y + g.bend.y }, { x: to.x - g.bend.x, y: to.y - g.bend.y }, to];
}

function branchPoint(g: Geometry, dest: number, t: number): Point {
  const [p0, c0, c1, p1] = branch(g, dest);
  const u = 1 - t;
  const mix = (a: number, b: number, c: number, d: number) => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
  return { x: mix(p0.x, c0.x, c1.x, p1.x), y: mix(p0.y, c0.y, c1.y, p1.y) };
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export interface DefenderOutcome {
  readonly won: boolean;
  readonly score: number;
  readonly max: number;
  readonly trust: number;
  readonly leaks: number;
  readonly firstWaveLeaks: number;
  readonly blocked: number;
  readonly hits: number;
  readonly waves: number;
  /** The board as it stood when the last wave started, for retrying that wave. */
  readonly checkpoint: Checkpoint | null;
}

export interface Checkpoint {
  readonly state: DefenderState;
  readonly firstWaveLeaks: number | null;
}

export function DefenderBoard({
  dataset,
  checkpoint,
  onDone,
}: {
  dataset: EmbedDataset;
  checkpoint: Checkpoint | null;
  onDone: (o: DefenderOutcome) => void;
}) {
  const waves = useMemo(() => wavesFor(dataset.difficulty), [dataset.difficulty]);
  const compact = useCompact();
  const g = compact ? PORTRAIT : WIDE;
  const board = useRef<HTMLDivElement>(null);
  const slotCount = slotsFor(dataset.difficulty);
  const positions = slotPositions(slotCount);
  const amounts = useMemo(() => dataset.fact.rows.map((r) => r.amount), [dataset]);
  const tenants = dataset.tenants.slice(0, 3);
  const max = waves.reduce((s, w) => s + w.rows * 5 + w.enemies.length * w.perEnemy * 15, 0) + 100;

  const [sim, setSim] = useState<DefenderState>(() => checkpoint?.state ?? initDefender(slotCount, tenants.length));
  const [paused, setPaused] = useState(false);
  const waveStart = useRef<Checkpoint | null>(null);
  const [selected, setSelected] = useState<ModuleId | null>(null);
  const [firstWaveLeaks, setFirstWaveLeaks] = useState<number | null>(checkpoint?.firstWaveLeaks ?? null);
  const [reported, setReported] = useState(false);

  const frame = useCallback((dt: number) => setSim((s) => stepDefender(s, dt, waves.length)), [waves.length]);
  useAnimationFrame(frame, sim.phase === 'live' && !paused);

  // Remember how many rows leaked in wave 1, before any defences: the "what you're missing" number.
  if (firstWaveLeaks === null && sim.wave >= 1) setFirstWaveLeaks(sim.leaks);

  useEffect(() => {
    if (reported || (sim.phase !== 'won' && sim.phase !== 'lost')) return;
    const t = window.setTimeout(() => {
      setReported(true);
      onDone({
        won: sim.phase === 'won',
        score: sim.score + sim.trust,
        max,
        trust: sim.trust,
        leaks: sim.leaks,
        firstWaveLeaks: firstWaveLeaks ?? sim.leaks,
        blocked: sim.blocked,
        hits: sim.hits,
        waves: sim.phase === 'won' ? waves.length : sim.wave,
        checkpoint: waveStart.current,
      });
    }, 800);
    return () => window.clearTimeout(t);
  }, [sim, reported, onDone, max, firstWaveLeaks, waves.length]);

  const wave = waves[Math.min(sim.wave, waves.length - 1)];
  const installed = new Set(sim.slots.filter((m): m is ModuleId => m !== null));

  const clickSlot = (i: number) => {
    const current = sim.slots[i];
    if (selected) {
      setSim((s) => placeModule(s, i, selected));
      setSelected(null);
    } else if (current) {
      setSim((s) => placeModule(s, i, null));
    }
  };

  const start = () => {
    if (!wave) return;
    waveStart.current = { state: sim, firstWaveLeaks };
    setPaused(false);
    setSim((s) => startWave(s, wave, amounts, tenants.length));
    if (compact) board.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  };
  const maxDelivered = Math.max(1, ...sim.delivered);

  const [pipeStart, pipeEnd] = g.pipe;
  const entry = pipeAt(g, 0.1);
  const half = g.slot / 2;
  const cloudBottom = { x: g.cloud.x, y: g.cloud.y + 26 };

  const boardView = (
    <div ref={board} className="pn-panel relative scroll-mt-28 overflow-hidden">
      <svg viewBox={`0 0 ${g.w} ${g.h}`} className="mx-auto block w-full max-w-[30rem] touch-manipulation select-none lg:max-w-none" role="group" aria-label="Embed pipeline">
        {/* Internet cloud: where attacks come from */}
        <g transform={`translate(${g.cloud.x},${g.cloud.y})`}>
          <ellipse rx={g.cloud.rx} ry={26} className="fill-danger/10 stroke-danger/50" strokeDasharray="4 4" />
          <text textAnchor="middle" y={4} className={cn('fill-danger font-mono font-bold', compact ? 'text-[11px]' : 'text-[12px]')}>
            THE INTERNET
          </text>
        </g>
        <path
          d={
            compact
              ? `M${cloudBottom.x},${cloudBottom.y} C${cloudBottom.x},${entry.y} ${entry.x + 60},${entry.y} ${entry.x + 14},${entry.y}`
              : `M${cloudBottom.x},${cloudBottom.y} C${cloudBottom.x},${entry.y - 60} ${entry.x},${entry.y - 60} ${entry.x},${entry.y - 14}`
          }
          fill="none"
          strokeDasharray="3 6"
          className="stroke-danger/50"
          strokeWidth={2}
        />

        {/* Database */}
        <g transform={compact ? `translate(${pipeStart.x - 48},4) scale(0.8)` : `translate(30,${pipeStart.y - 70})`}>
          <path d="M0,18 L0,122 C0,138 120,138 120,122 L120,18" className="fill-card stroke-border" strokeWidth={1.5} />
          <ellipse cx={60} cy={18} rx={60} ry={16} className="fill-muted stroke-border" strokeWidth={1.5} />
          <path d="M0,55 C0,71 120,71 120,55 M0,90 C0,106 120,106 120,90" fill="none" className="stroke-border" />
          <text x={60} y={82} textAnchor="middle" className={cn('fill-foreground font-mono font-bold', compact ? 'text-[14px]' : 'text-[12px]')}>
            {dataset.fact.table}
          </text>
          {compact ? null : (
            <text x={60} y={160} textAnchor="middle" className="fill-muted-foreground font-mono text-[10px]">
              your database
            </text>
          )}
        </g>

        {/* Pipe */}
        {compact ? (
          <rect x={pipeStart.x - 14} y={pipeStart.y - 4} width={28} height={pipeEnd.y - pipeStart.y + 4} rx={14} className="fill-muted stroke-border" />
        ) : (
          <rect x={pipeStart.x - 20} y={pipeStart.y - 14} width={pipeEnd.x - pipeStart.x + 20} height={28} rx={14} className="fill-muted stroke-border" />
        )}
        <line x1={pipeStart.x} y1={pipeStart.y} x2={pipeEnd.x} y2={pipeEnd.y} strokeWidth={2} className="pn-edge-flow stroke-primary/40" />
        <text
          transform={compact ? `translate(22,${(pipeStart.y + pipeEnd.y) / 2}) rotate(-90)` : `translate(${(pipeStart.x + pipeEnd.x) / 2},${pipeStart.y + 74})`}
          textAnchor="middle"
          className="fill-muted-foreground font-mono text-[11px] tracking-[0.2em]"
        >
          NOESIS EMBED GATEWAY
        </text>

        {/* Branches */}
        {tenants.map((_, i) => {
          const [p0, c0, c1, p1] = branch(g, i);
          return (
            <path
              key={i}
              d={`M${p0.x},${p0.y} C${c0.x},${c0.y} ${c1.x},${c1.y} ${p1.x},${p1.y}`}
              fill="none"
              strokeWidth={10}
              strokeLinecap="round"
              className="stroke-muted"
            />
          );
        })}
        <circle cx={pipeEnd.x} cy={pipeEnd.y} r={13} className={cn('stroke-border', installed.has('tenant-filter') ? 'fill-success' : 'fill-card')} strokeWidth={2} />

        {/* Slots */}
        {positions.map((t, i) => {
          const m = sim.slots[i];
          const p = pipeAt(g, t);
          const Icon = m ? MODULE_ICON[m] : null;
          const armed = selected !== null;
          return (
            <g
              key={i}
              transform={`translate(${p.x - half},${p.y - half})`}
              role="button"
              tabIndex={0}
              aria-label={m ? `Slot ${i + 1}: ${MODULES[m].name}. Select to remove.` : `Empty slot ${i + 1}`}
              onClick={() => clickSlot(i)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  clickSlot(i);
                }
              }}
              className="cursor-pointer outline-none [&:focus-visible>rect]:stroke-ring"
            >
              <rect
                width={g.slot}
                height={g.slot}
                rx={compact ? 12 : 16}
                strokeWidth={2}
                strokeDasharray={m ? undefined : '6 5'}
                className={cn(m ? 'fill-primary/20 stroke-primary' : armed ? 'pn-pulse fill-card stroke-warning' : 'fill-card stroke-border')}
              />
              {Icon ? (
                <foreignObject x={half - 16} y={compact ? half - 16 : 10} width={32} height={32}>
                  <Icon className="size-8 text-primary" aria-hidden />
                </foreignObject>
              ) : (
                <text x={half} y={half + 9} textAnchor="middle" className={cn('font-mono text-[28px]', armed ? 'fill-warning' : 'fill-muted-foreground')}>
                  +
                </text>
              )}
              {compact && (m || armed) ? (
                <text x={g.slot + 10} y={half + 4} className={cn('font-mono text-[11px] font-bold', m ? 'fill-foreground' : 'fill-warning')}>
                  {m ? clip(MODULES[m].name, 20) : 'Tap to place'}
                </text>
              ) : m ? (
                <text x={half} y={58} textAnchor="middle" className="fill-foreground font-mono text-[9.5px] font-bold">
                  {clip(MODULES[m].name, 13)}
                </text>
              ) : null}
            </g>
          );
        })}

        {/* Dashboards */}
        {tenants.map((t, i) => {
          const at = dashAt(g, i);
          const pad = compact ? 9 : 14;
          const bar = g.dash.w - pad * 2;
          const ratio = (sim.delivered[i] ?? 0) / maxDelivered;
          return (
            <g key={t.value} transform={`translate(${at.x},${at.y})`}>
              <title>{t.name}</title>
              <rect width={g.dash.w} height={g.dash.h} rx={12} strokeWidth={2} className={cn('fill-card', TENANT_STROKE[i])} />
              <rect width={g.dash.w} height={24} rx={12} className={cn(TENANT_FILL[i], 'opacity-25')} />
              <circle cx={pad + 1} cy={12} r={compact ? 4 : 5} className={TENANT_FILL[i]} />
              <text x={compact ? 19 : 26} y={16} className={cn('fill-foreground font-mono font-bold', compact ? 'text-[10px]' : 'text-[11px]')}>
                {clip(t.name, compact ? 14 : 22)}
              </text>
              <text x={pad} y={compact ? 40 : 52} className="fill-muted-foreground font-mono text-[9.5px]">
                {clip(dataset.fact.amountLabel.toUpperCase(), compact ? 16 : 30)}
              </text>
              <text x={pad} y={compact ? 61 : 78} className={cn('fill-foreground font-mono font-black', compact ? 'text-[15px]' : 'text-[22px]')}>
                {formatInr(sim.delivered[i] ?? 0)}
              </text>
              <rect x={pad} y={compact ? 72 : 92} width={bar} height={10} rx={5} className="fill-muted" />
              <rect x={pad} y={compact ? 72 : 92} width={bar * ratio} height={10} rx={5} className={TENANT_FILL[i]} />
            </g>
          );
        })}

        {/* Flyers */}
        {sim.flyers.map((f) => {
          let p: Point;
          if (f.b >= 0) p = branchPoint(g, f.dest, f.b);
          else if (f.kind !== 'row' && f.x < 0.1) {
            const k = f.x / 0.1;
            p = { x: cloudBottom.x + (entry.x - cloudBottom.x) * k, y: cloudBottom.y + (entry.y - cloudBottom.y) * k };
          } else p = pipeAt(g, f.x);
          if (f.kind === 'row') {
            return <circle key={f.id} cx={p.x} cy={p.y} r={7} className={cn(TENANT_FILL[f.tenant], 'stroke-background')} strokeWidth={1.5} />;
          }
          return (
            <g key={f.id} transform={`translate(${p.x},${p.y})`}>
              <rect x={-9} y={-9} width={18} height={18} rx={3} transform="rotate(45)" className="fill-danger" />
              <text x={compact ? -32 : 0} y={compact ? 4 : -18} textAnchor={compact ? 'end' : 'middle'} className="fill-danger font-mono text-[10px] font-bold">
                {ENEMIES[f.kind as EnemyId].tag.replace('tenant', dataset.tenantColumn)}
              </text>
            </g>
          );
        })}

        {/* Bursts */}
        {sim.bursts.map((b) => {
          const k = b.age / 0.9;
          const at = b.at.kind === 'slot' ? pipeAt(g, positions[b.at.index] ?? 0) : dashCentre(g, b.at.index);
          const label = b.tone === 'block' ? 'BLOCKED' : b.tone === 'leak' ? 'DATA LEAK!' : b.tone === 'hit' ? 'BREACH!' : '';
          const good = b.tone === 'block' || b.tone === 'ok';
          return (
            <g key={b.id} transform={`translate(${at.x},${at.y})`} opacity={1 - k}>
              <circle r={b.tone === 'ok' ? 10 + k * 20 : 20 + k * (compact ? 36 : 60)} fill="none" strokeWidth={b.tone === 'ok' ? 2 : 4} className={good ? 'stroke-success' : 'stroke-danger'} />
              {label ? (
                <text y={-34 - k * 26} textAnchor="middle" className={cn('font-mono text-[15px] font-black', good ? 'fill-success' : 'fill-danger')}>
                  {label}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );

  const tray = (
    <div className="pn-panel p-4">
      <p className="pn-label text-muted-foreground">Defence modules</p>
      <p role="status" className="mt-1 text-small">
        {selected ? (
          <>
            <span className="font-semibold">{MODULES[selected].name}:</span> {MODULES[selected].what} Now tap a slot on the gateway.
          </>
        ) : (
          'Pick a module, then tap a slot on the gateway. Tap a filled slot to empty it.'
        )}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {MODULE_ORDER.map((id) => {
          const m = MODULES[id];
          const Icon = MODULE_ICON[id];
          const on = installed.has(id);
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSelected((s) => (s === id ? null : id))}
              aria-pressed={selected === id}
              className={cn(
                'flex flex-col items-start gap-1.5 rounded-xl border p-2.5 text-left transition-all hover:-translate-y-0.5 lg:flex-row lg:items-start lg:gap-3 lg:p-3',
                selected === id ? 'pn-ring border-primary bg-primary/15' : on ? 'border-success/50 bg-success/10' : 'border-border bg-background/40 hover:border-primary/60',
              )}
            >
              <div className="flex w-full items-center justify-between gap-2 lg:w-auto">
                <Icon className={cn('size-5 shrink-0 lg:mt-0.5 lg:size-6', on ? 'text-success' : 'text-primary')} aria-hidden />
                {on ? <span className="pn-label text-[9px] text-success lg:hidden">on</span> : null}
              </div>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 text-caption font-bold lg:text-small">
                  {m.name}
                  {on ? <span className="pn-label hidden text-[9px] text-success lg:inline">installed</span> : null}
                </span>
                <span className="hidden text-caption text-muted-foreground lg:block">{m.what}</span>
                <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground lg:mt-1">
                  {m.blocks ? `stops: ${ENEMIES[m.blocks].name}` : 'routes rows to tenant'}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      {sim.phase === 'build' || sim.phase === 'between' ? (
        <WaveBanner dataset={dataset} state={sim} waveIndex={sim.wave} enemies={wave?.enemies ?? []} onStart={start} />
      ) : null}

      {/* HUD */}
      <div className="pn-panel sticky top-2 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 lg:static lg:gap-x-6 lg:px-4 lg:py-2.5">
        <span className="flex items-center gap-2">
          <Swords className="size-4 text-danger" aria-hidden />
          <span className="pn-label text-muted-foreground">Wave</span>
          <span className="font-mono text-body font-bold">
            {Math.min(sim.wave + 1, waves.length)}/{waves.length}
          </span>
        </span>
        <span className="flex min-w-[7.5rem] flex-1 items-center gap-2">
          <ShieldCheck className="size-4 shrink-0 text-success" aria-hidden />
          <span className="pn-label hidden text-muted-foreground sm:inline">Trust</span>
          <span className="h-3 flex-1 overflow-hidden rounded-full bg-muted">
            <span
              className={cn('block h-full rounded-full transition-all duration-300', sim.trust > 60 ? 'bg-success' : sim.trust > 30 ? 'bg-warning' : 'bg-danger')}
              style={{ width: `${sim.trust}%` }}
            />
          </span>
          <span className="font-mono text-small font-bold tabular-nums">{sim.trust}</span>
        </span>
        <span className="font-mono text-caption text-muted-foreground">
          leaks <span className="font-bold text-danger">{sim.leaks}</span> · blocked <span className="font-bold text-success">{sim.blocked}</span>
        </span>
        {sim.phase === 'live' ? <PauseButton paused={paused} onToggle={() => setPaused((p) => !p)} /> : null}
        <span className="flex w-full flex-wrap items-center gap-1.5 lg:w-auto">
          <span className="pn-label text-muted-foreground">Incoming</span>
          <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-caption">rows ×{wave?.rows}</span>
          {wave?.enemies.map((e) => (
            <span key={e} className="rounded-full border border-danger/50 bg-danger/15 px-2 py-0.5 font-mono text-caption text-danger">
              {ENEMIES[e].name} ×{wave.perEnemy}
            </span>
          ))}
        </span>
      </div>

      {/* On a phone the modules sit next to the slots they go into. */}
      {compact ? tray : null}
      {boardView}
      {compact ? null : tray}

      <p className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
        {tenants.map((t, i) => (
          <span key={t.value} className="inline-flex items-center gap-1.5">
            <span className={cn('size-2.5 rounded-full', TENANT_BG[i])} aria-hidden /> {t.name} rows ({dataset.tenantColumn} = {t.value})
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rotate-45 bg-danger" aria-hidden /> attacks
        </span>
      </p>
    </div>
  );
}

function WaveBanner({
  dataset,
  state,
  waveIndex,
  enemies,
  onStart,
}: {
  dataset: EmbedDataset;
  state: DefenderState;
  waveIndex: number;
  enemies: readonly EnemyId[];
  onStart: () => void;
}) {
  const filtered = state.slots.includes('tenant-filter');
  const first = waveIndex === 0;
  const intel = first
    ? `Rows from ${dataset.tenants.length} customers flow from ${dataset.fact.table} to their dashboards. The gateway has no defences yet. Hit start and watch where the rows land.`
    : waveIndex === 1 && !filtered
      ? `Rows landed on the wrong customer’s dashboard. Install the Tenant filter: Embed injects WHERE ${dataset.tenantColumn} = $1 on the server, from the verified token.`
      : enemies.map((e) => ENEMIES[e].intel).join(' ');
  return (
    <div className={cn('pn-panel pn-pop relative flex flex-col gap-4 p-4 sm:p-5 md:flex-row md:items-center', first ? 'pn-ring' : state.leaks ? 'pn-ring-danger' : 'pn-ring-success')}>
      <div className="flex-1">
        <p className={cn('pn-label', first ? 'text-primary' : state.leaks ? 'text-danger' : 'text-success')}>
          {first ? 'Wave 1 · before Embed' : `Wave ${waveIndex} over · trust ${state.trust} · leaks ${state.leaks} · blocked ${state.blocked}`}
        </p>
        <h2 className="mt-1 text-h2 font-black">
          {first
            ? 'Ship the dashboard'
            : waveIndex === 1 && state.leaks
              ? `${state.leaks} row${state.leaks === 1 ? '' : 's'} reached the wrong customer`
              : `Wave ${waveIndex + 1} incoming`}
        </h2>
        <p className="mt-1 max-w-3xl text-small text-muted-foreground">
          <span className="pn-label mr-1.5 text-primary">Intel</span>
          {intel}
        </p>
        {enemies.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {enemies.map((e) => (
              <span key={e} className="rounded-full border border-danger/50 bg-danger/15 px-3 py-1 font-mono text-caption font-bold text-danger">
                {ENEMIES[e].name}
              </span>
            ))}
          </div>
        ) : null}
        {!first ? <p className="mt-2 text-caption text-muted-foreground">Set up your gateway below, then start the wave.</p> : null}
      </div>
      <GameButton className="w-full shrink-0 px-6 py-3 md:w-auto" onClick={onStart} autoFocus>
        <Swords className="size-4" aria-hidden /> Start wave {waveIndex + 1}
      </GameButton>
    </div>
  );
}
