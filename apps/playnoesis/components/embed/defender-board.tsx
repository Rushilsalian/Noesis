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

// Board geometry (SVG units).
const W = 1000;
const H = 520;
const PIPE_Y = 260;
const PIPE_X0 = 170;
const PIPE_X1 = 690;
const DASH_X = 790;
const DASH_W = 200;
const DASH_H = 118;
const DASH_Y = [95, 260, 425];
const CLOUD = { x: 250, y: 58 };

const pipeX = (x: number) => PIPE_X0 + x * (PIPE_X1 - PIPE_X0);

function branchPoint(dest: number, t: number) {
  const x0 = PIPE_X1;
  const y0 = PIPE_Y;
  const x1 = DASH_X;
  const y1 = DASH_Y[dest] ?? PIPE_Y;
  const u = 1 - t;
  const cx0 = x0 + 50;
  const cx1 = x1 - 50;
  return {
    x: u * u * u * x0 + 3 * u * u * t * cx0 + 3 * u * t * t * cx1 + t * t * t * x1,
    y: u * u * u * y0 + 3 * u * u * t * y0 + 3 * u * t * t * y1 + t * t * t * y1,
  };
}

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
  };
  const maxDelivered = Math.max(1, ...sim.delivered);

  return (
    <div className="flex flex-col gap-3">
      {sim.phase === 'build' || sim.phase === 'between' ? (
        <WaveBanner dataset={dataset} state={sim} waveIndex={sim.wave} enemies={wave?.enemies ?? []} onStart={start} />
      ) : null}

      {/* HUD */}
      <div className="pn-panel flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5">
        <span className="flex items-center gap-2">
          <Swords className="size-4 text-danger" aria-hidden />
          <span className="pn-label text-muted-foreground">Wave</span>
          <span className="font-mono text-body font-bold">
            {Math.min(sim.wave + 1, waves.length)}/{waves.length}
          </span>
        </span>
        <span className="flex min-w-48 flex-1 items-center gap-2">
          <ShieldCheck className="size-4 text-success" aria-hidden />
          <span className="pn-label text-muted-foreground">Trust</span>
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
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="pn-label text-muted-foreground">Incoming</span>
          <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-caption">rows ×{wave?.rows}</span>
          {wave?.enemies.map((e) => (
            <span key={e} className="rounded-full border border-danger/50 bg-danger/15 px-2 py-0.5 font-mono text-caption text-danger">
              {ENEMIES[e].name} ×{wave.perEnemy}
            </span>
          ))}
        </span>
      </div>

      <div className="pn-panel relative overflow-hidden">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full select-none" role="group" aria-label="Embed pipeline">
          <defs>
            <filter id="pn-dglow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Internet cloud: where attacks come from */}
          <g transform={`translate(${CLOUD.x},${CLOUD.y})`}>
            <ellipse rx={58} ry={26} className="fill-danger/10 stroke-danger/50" strokeDasharray="4 4" />
            <text textAnchor="middle" y={5} className="fill-danger font-mono text-[12px] font-bold">
              THE INTERNET
            </text>
          </g>
          <path d={`M${CLOUD.x},${CLOUD.y + 26} C${CLOUD.x},${PIPE_Y - 60} ${pipeX(0.1)},${PIPE_Y - 60} ${pipeX(0.1)},${PIPE_Y - 14}`} fill="none" strokeDasharray="3 6" className="stroke-danger/50" strokeWidth={2} />

          {/* Database */}
          <g transform={`translate(${30},${PIPE_Y - 70})`}>
            <path d="M0,18 L0,122 C0,138 120,138 120,122 L120,18" className="fill-card stroke-border" strokeWidth={1.5} />
            <ellipse cx={60} cy={18} rx={60} ry={16} className="fill-muted stroke-border" strokeWidth={1.5} />
            <path d="M0,55 C0,71 120,71 120,55 M0,90 C0,106 120,106 120,90" fill="none" className="stroke-border" />
            <text x={60} y={78} textAnchor="middle" className="fill-foreground font-mono text-[12px] font-bold">
              {dataset.fact.table}
            </text>
            <text x={60} y={160} textAnchor="middle" className="fill-muted-foreground font-mono text-[10px]">
              your database
            </text>
          </g>

          {/* Pipe */}
          <rect x={PIPE_X0 - 20} y={PIPE_Y - 14} width={PIPE_X1 - PIPE_X0 + 20} height={28} rx={14} className="fill-muted stroke-border" />
          <line x1={PIPE_X0 - 10} y1={PIPE_Y} x2={PIPE_X1} y2={PIPE_Y} strokeWidth={2} className="pn-edge-flow stroke-primary/40" />
          <text x={(PIPE_X0 + PIPE_X1) / 2} y={PIPE_Y + 74} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px] tracking-[0.2em]">
            NOESIS EMBED GATEWAY
          </text>

          {/* Branches */}
          {tenants.map((_, i) => (
            <path
              key={i}
              d={`M${PIPE_X1},${PIPE_Y} C${PIPE_X1 + 50},${PIPE_Y} ${DASH_X - 50},${DASH_Y[i]} ${DASH_X},${DASH_Y[i]}`}
              fill="none"
              strokeWidth={10}
              strokeLinecap="round"
              className="stroke-muted"
            />
          ))}
          <circle cx={PIPE_X1} cy={PIPE_Y} r={13} className={cn('stroke-border', installed.has('tenant-filter') ? 'fill-success' : 'fill-card')} strokeWidth={2} />

          {/* Slots */}
          {positions.map((p, i) => {
            const m = sim.slots[i];
            const x = pipeX(p);
            const Icon = m ? MODULE_ICON[m] : null;
            const armed = selected !== null;
            return (
              <g
                key={i}
                transform={`translate(${x - 38},${PIPE_Y - 38})`}
                role="button"
                tabIndex={0}
                aria-label={m ? `Slot ${i + 1}: ${MODULES[m].name}. Click to remove.` : `Empty slot ${i + 1}`}
                onClick={() => clickSlot(i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    clickSlot(i);
                  }
                }}
                className="cursor-pointer outline-none"
              >
                <rect
                  width={76}
                  height={76}
                  rx={16}
                  strokeWidth={2}
                  strokeDasharray={m ? undefined : '6 5'}
                  className={cn(m ? 'fill-primary/20 stroke-primary' : armed ? 'pn-pulse fill-card stroke-warning' : 'fill-card stroke-border')}
                  filter={m ? 'url(#pn-dglow)' : undefined}
                />
                {Icon && m ? (
                  <>
                    <foreignObject x={22} y={10} width={32} height={32}>
                      <Icon className="size-8 text-primary" aria-hidden />
                    </foreignObject>
                    <text x={38} y={58} textAnchor="middle" className="fill-foreground font-mono text-[9.5px] font-bold">
                      {MODULES[m].name.length > 13 ? `${MODULES[m].name.slice(0, 12)}…` : MODULES[m].name}
                    </text>
                  </>
                ) : (
                  <text x={38} y={47} textAnchor="middle" className={cn('font-mono text-[28px]', armed ? 'fill-warning' : 'fill-muted-foreground')}>
                    +
                  </text>
                )}
              </g>
            );
          })}

          {/* Dashboards */}
          {tenants.map((t, i) => {
            const y = (DASH_Y[i] ?? 0) - DASH_H / 2;
            const ratio = (sim.delivered[i] ?? 0) / maxDelivered;
            return (
              <g key={t.value} transform={`translate(${DASH_X},${y})`}>
                <rect width={DASH_W} height={DASH_H} rx={12} strokeWidth={2} className={cn('fill-card', TENANT_STROKE[i])} />
                <rect width={DASH_W} height={24} rx={12} className={cn(TENANT_FILL[i], 'opacity-25')} />
                <circle cx={14} cy={12} r={5} className={TENANT_FILL[i]} />
                <text x={26} y={16} className="fill-foreground font-mono text-[11px] font-bold">
                  {t.name.length > 22 ? `${t.name.slice(0, 21)}…` : t.name}
                </text>
                <text x={14} y={52} className="fill-muted-foreground font-mono text-[9.5px]">
                  {dataset.fact.amountLabel.toUpperCase()}
                </text>
                <text x={14} y={78} className="fill-foreground font-mono text-[22px] font-black">
                  {formatInr(sim.delivered[i] ?? 0)}
                </text>
                <rect x={14} y={92} width={DASH_W - 28} height={10} rx={5} className="fill-muted" />
                <rect x={14} y={92} width={(DASH_W - 28) * ratio} height={10} rx={5} className={TENANT_FILL[i]} />
              </g>
            );
          })}

          {/* Flyers */}
          {sim.flyers.map((f) => {
            let p: { x: number; y: number };
            if (f.b >= 0) p = branchPoint(f.dest, f.b);
            else if (f.kind !== 'row' && f.x < 0.1) {
              const k = f.x / 0.1;
              p = { x: CLOUD.x + (pipeX(0.1) - CLOUD.x) * k, y: CLOUD.y + 26 + (PIPE_Y - CLOUD.y - 26) * k };
            } else p = { x: pipeX(f.x), y: PIPE_Y };
            if (f.kind === 'row') {
              return <circle key={f.id} cx={p.x} cy={p.y} r={7} className={cn(TENANT_FILL[f.tenant], 'stroke-background')} strokeWidth={1.5} />;
            }
            return (
              <g key={f.id} transform={`translate(${p.x},${p.y})`}>
                <rect x={-9} y={-9} width={18} height={18} rx={3} transform="rotate(45)" className="fill-danger" filter="url(#pn-dglow)" />
                <text y={-18} textAnchor="middle" className="fill-danger font-mono text-[10px] font-bold">
                  {ENEMIES[f.kind as EnemyId].tag.replace('tenant', dataset.tenantColumn)}
                </text>
              </g>
            );
          })}

          {/* Bursts */}
          {sim.bursts.map((b) => {
            const k = b.age / 0.9;
            const at =
              b.at.kind === 'slot'
                ? { x: pipeX(positions[b.at.index] ?? 0), y: PIPE_Y }
                : { x: DASH_X + DASH_W / 2, y: DASH_Y[b.at.index] ?? PIPE_Y };
            const label = b.tone === 'block' ? 'BLOCKED' : b.tone === 'leak' ? 'DATA LEAK!' : b.tone === 'hit' ? 'BREACH!' : '';
            const good = b.tone === 'block' || b.tone === 'ok';
            return (
              <g key={b.id} transform={`translate(${at.x},${at.y})`} opacity={1 - k}>
                <circle r={b.tone === 'ok' ? 10 + k * 20 : 20 + k * 60} fill="none" strokeWidth={b.tone === 'ok' ? 2 : 4} className={good ? 'stroke-success' : 'stroke-danger'} />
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

      {/* Tray */}
      <div className="pn-panel p-4">
        <p className="pn-label text-muted-foreground">
          Defence modules · pick one, then click a slot on the gateway{selected ? ` · placing ${MODULES[selected].name}` : ''}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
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
                  'flex items-start gap-3 rounded-xl border p-3 text-left transition-all hover:-translate-y-0.5',
                  selected === id ? 'pn-glow border-primary bg-primary/15' : on ? 'border-success/50 bg-success/10' : 'border-border bg-background/40 hover:border-primary/60',
                )}
              >
                <Icon className={cn('mt-0.5 size-6 shrink-0', on ? 'text-success' : 'text-primary')} aria-hidden />
                <span>
                  <span className="flex items-center gap-2 text-small font-bold">
                    {m.name}
                    {on ? <span className="pn-label text-[9px] text-success">installed</span> : null}
                  </span>
                  <span className="block text-caption text-muted-foreground">{m.what}</span>
                  <span className="mt-1 block font-mono text-[10px] text-muted-foreground">
                    {m.blocks ? `stops: ${ENEMIES[m.blocks].name}` : 'routes rows to their own tenant'}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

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
    <div className={cn('pn-panel pn-pop relative flex flex-col gap-4 p-5 md:flex-row md:items-center', first ? 'pn-glow' : state.leaks ? 'pn-glow-danger' : 'pn-glow-success')}>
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
      <GameButton className="shrink-0 px-6 py-3" onClick={onStart} autoFocus>
        <Swords className="size-4" aria-hidden /> Start wave {waveIndex + 1}
      </GameButton>
    </div>
  );
}
