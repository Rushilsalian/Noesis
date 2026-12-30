'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Play, Shield, Skull, Target } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import { downstream, NODE_H, PAD, type GraphIndex, type GraphLayout } from '../../lib/lineage/graph';
import {
  BURST_LIFE,
  initSpill,
  shieldsUsed,
  spillResult,
  stepSpill,
  toggleShield,
  type SpillConfig,
  type SpillState,
} from '../../lib/lineage/spill';
import type { LineageDataset, NodeKind } from '../../lib/lineage/types';
import { GameButton } from '../game/fx';
import { PauseButton } from '../game/pause-button';
import { scrollBehavior } from '../game/use-compact';
import { useAnimationFrame } from '../game/use-frame';
import { KIND_META, splitName } from './lineage-graph';

export interface Pos {
  readonly x: number;
  readonly y: number;
}

const KIND_ORDER: NodeKind[] = ['external', 'table', 'function', 'procedure', 'view'];

/** "Names only": every object in a tidy grid, no structure. What a team without lineage sees. */
export function gridPositions({ nodes, width, nodeW, colGap, padX }: GraphLayout): Map<string, Pos> {
  const cols = Math.max(1, Math.floor((width - padX * 2 + colGap) / (nodeW + colGap)));
  const sorted = [...nodes].sort(
    (a, b) => KIND_ORDER.indexOf(a.node.kind) - KIND_ORDER.indexOf(b.node.kind) || a.node.id.localeCompare(b.node.id),
  );
  const map = new Map<string, Pos>();
  sorted.forEach((n, i) => map.set(n.node.id, { x: padX + (i % cols) * (nodeW + colGap), y: PAD + Math.floor(i / cols) * (NODE_H + 40) }));
  return map;
}

export function bezier(a: Pos, b: Pos, t: number, nodeW: number): Pos {
  const x1 = a.x + nodeW / 2;
  const y1 = a.y + NODE_H;
  const x2 = b.x + nodeW / 2;
  const y2 = b.y;
  const dy = Math.max(30, Math.abs(y2 - y1) / 2);
  const c1 = { x: x1, y: y1 + dy };
  const c2 = { x: x2, y: y2 - dy };
  const u = 1 - t;
  return {
    x: u * u * u * x1 + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * x2,
    y: u * u * u * y1 + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * y2,
  };
}

export function edgePath(a: Pos, b: Pos, nodeW: number): string {
  const x1 = a.x + nodeW / 2;
  const y1 = a.y + NODE_H;
  const x2 = b.x + nodeW / 2;
  const y2 = b.y;
  const dy = Math.max(30, Math.abs(y2 - y1) / 2);
  return `M${x1},${y1} C${x1},${y1 + dy} ${x2},${y2 - dy} ${x2},${y2}`;
}

export interface SpillOutcome {
  readonly safe: number;
  readonly total: number;
  readonly shieldsLeft: number;
  readonly blocked: number;
}

export function SpillBoard({
  dataset,
  index,
  cfg,
  layout,
  fog,
  scanCharges,
  onDone,
}: {
  dataset: LineageDataset;
  index: GraphIndex;
  cfg: SpillConfig;
  layout: GraphLayout;
  fog: boolean;
  scanCharges: number;
  onDone: (o: SpillOutcome) => void;
}) {
  const { nodeW } = layout;
  const board = useRef<HTMLDivElement>(null);
  const grid = useMemo(() => gridPositions(layout), [layout]);
  const mapPos = useMemo(() => new Map(layout.nodes.map((n) => [n.node.id, { x: n.x, y: n.y }] as const)), [layout]);
  const gridHeight = Math.max(...[...grid.values()].map((p) => p.y)) + NODE_H + PAD;
  const height = fog ? gridHeight : Math.max(layout.height, gridHeight);

  // The map round opens on the grid and glides into the lineage layout: the "scan" moment.
  const [revealed, setRevealed] = useState(fog);
  useEffect(() => {
    if (fog) return;
    const t = window.setTimeout(() => setRevealed(true), 400);
    return () => window.clearTimeout(t);
  }, [fog]);
  const positions = fog || !revealed ? grid : mapPos;

  const [sim, setSim] = useState<SpillState>(() => initSpill(fog ? 7 : 8.5));
  const [scanMode, setScanMode] = useState(false);
  const [charges, setCharges] = useState(scanCharges);
  const [scan, setScan] = useState<{ from: string; until: number } | null>(null);
  const [reported, setReported] = useState(false);
  // The round waits for the player, so the countdown never runs while the board is off screen.
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const start = () => {
    setStarted(true);
    board.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  };

  const frame = useCallback(
    (dt: number) => {
      setSim((s) => stepSpill(s, cfg, dt));
    },
    [cfg],
  );
  useAnimationFrame(frame, started && sim.phase !== 'over' && !paused && (fog || revealed));

  useEffect(() => {
    if (sim.phase !== 'over' || reported) return;
    const t = window.setTimeout(() => {
      setReported(true);
      const r = spillResult(sim, cfg);
      onDone({ safe: r.safe, total: r.total, shieldsLeft: cfg.budget - shieldsUsed(sim), blocked: sim.blocked });
    }, 900);
    return () => window.clearTimeout(t);
  }, [sim, cfg, onDone, reported]);

  const scanSet = useMemo(() => (scan && scan.until > sim.clock ? downstream(index, scan.from) : null), [scan, sim.clock, index]);

  const clickNode = (id: string) => {
    if (sim.phase === 'over') return;
    if (scanMode && charges > 0) {
      setScan({ from: id, until: sim.clock + 6 });
      setCharges((c) => c - 1);
      setScanMode(false);
      return;
    }
    setSim((s) => toggleShield(s, cfg, id));
  };

  const result = spillResult(sim, cfg);
  const used = shieldsUsed(sim);
  const prepSeconds = Math.ceil(sim.prepLeft);

  return (
    <div ref={board} className="flex scroll-mt-2 flex-col gap-3 lg:scroll-mt-20">
      {/* Round HUD: stays in view while a tall board scrolls */}
      <div className="pn-panel sticky top-2 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 lg:static lg:gap-x-6 lg:px-4 lg:py-2.5">
        <span className="flex items-center gap-2">
          <span className="pn-label hidden text-muted-foreground sm:inline">Shields</span>
          <span className="flex gap-1" role="img" aria-label={`${cfg.budget - used} of ${cfg.budget} shields left`}>
            {Array.from({ length: cfg.budget }, (_, i) => (
              <Shield key={i} aria-hidden className={cn('size-5 transition-all', i < cfg.budget - used ? 'fill-success/30 text-success' : 'scale-75 text-border')} />
            ))}
          </span>
        </span>
        <span className="flex items-center gap-2">
          <span className="pn-label text-muted-foreground"><span className="hidden sm:inline">Reports </span>safe</span>
          <span className="font-mono text-body font-bold tabular-nums">
            <span className={result.lost ? 'text-danger' : 'text-success'}>{result.safe}</span>/{result.total}
          </span>
        </span>
        {!fog ? (
          <GameButton
            variant={scanMode ? 'success' : 'ghost'}
            className="px-3 py-1.5 text-caption"
            disabled={charges === 0 || sim.phase === 'over'}
            onClick={() => setScanMode((m) => !m)}
            aria-pressed={scanMode}
          >
            <Crosshair className="size-4" aria-hidden /> Impact scan ×{charges}
          </GameButton>
        ) : null}
        {!started ? (
          <GameButton variant="success" className="px-3 py-1.5 text-caption" onClick={start}>
            <Play className="size-4 fill-current" aria-hidden /> Start round
          </GameButton>
        ) : sim.phase !== 'over' ? (
          <PauseButton paused={paused} onToggle={() => setPaused((p) => !p)} />
        ) : null}
        <span className="w-full font-mono text-caption font-semibold sm:ml-auto sm:w-auto sm:text-small">
          {!started ? (
            <span className="text-muted-foreground">Look around, then start</span>
          ) : sim.phase === 'prep' ? (
            <span className="text-warning">Deploy lands in {prepSeconds}s<span className="hidden sm:inline"> · place shields now</span></span>
          ) : sim.phase === 'live' ? (
            <span className="pn-blink text-danger">● Spill live</span>
          ) : (
            <span className="text-muted-foreground">Spill over</span>
          )}
        </span>
      </div>

      <div className="pn-panel relative overflow-hidden">
        {!fog ? (
          <div className={cn('pointer-events-none border-b border-success/30 bg-success/5 px-3 py-2 font-mono text-caption text-success transition-opacity duration-700', sim.clock > 2.5 && 'opacity-60')}>
            $ noesis-lineage scan --database {dataset.database} → {dataset.nodes.length} objects · {dataset.edges.length} edges
          </div>
        ) : (
          <div className="pointer-events-none border-b border-danger/30 bg-danger/5 px-3 py-2 font-mono text-caption text-danger">
            Object Explorer · names only · no dependencies
          </div>
        )}
        {started && sim.phase === 'prep' && (fog || revealed) ? (
          <div className="pointer-events-none absolute right-3 top-12 z-10 flex justify-center lg:inset-x-0 lg:right-auto lg:top-14">
            <span key={prepSeconds} className="pn-pop font-mono text-[44px] font-black leading-none text-warning lg:text-[64px]">
              {prepSeconds}
            </span>
          </div>
        ) : null}
        {scanMode ? (
          <div className="pointer-events-none absolute inset-x-0 top-12 z-10 flex justify-center lg:bottom-3 lg:top-auto">
            <span className="rounded-full bg-primary px-3 py-1 font-mono text-caption font-bold text-primary-foreground">Tap a node to scan its impact</span>
          </div>
        ) : null}

        <div className="p-1 sm:p-2">
          <svg viewBox={`0 0 ${layout.width} ${height}`} className="mx-auto block w-full max-w-[30rem] overflow-visible touch-manipulation select-none lg:max-w-none" role="group" aria-label="Lineage board. Select a node to place a shield.">

          {/* Edges */}
          {revealed || fog
            ? cfg.edges.map((e, i) => {
                const a = positions.get(e.from);
                const b = positions.get(e.to);
                if (!a || !b) return null;
                if (fog && !sim.revealed[i]) return null;
                const hot = sim.infectedAt[e.from] !== undefined && sim.emitted[e.from];
                const scanned = scanSet && (scanSet.has(e.to) && (scanSet.has(e.from) || e.from === scan?.from));
                return (
                  <path
                    key={`${e.from}>${e.to}`}
                    d={edgePath(a, b, nodeW)}
                    fill="none"
                    strokeWidth={hot || scanned ? 2.5 : 1.4}
                    className={cn(
                      !fog && 'mk-draw',
                      hot ? 'stroke-danger' : scanned ? 'pn-edge-flow stroke-primary' : 'stroke-input',
                    )}
                    style={{ ['--mk-dash' as string]: '900', animationDelay: '0.9s' }}
                  />
                );
              })
            : null}

          {/* Packets */}
          {sim.packets.map((p) => {
            const e = cfg.edges[p.edge];
            if (!e) return null;
            if (fog && !p.bad) return null;
            if (!fog && !revealed) return null;
            const a = positions.get(e.from);
            const b = positions.get(e.to);
            if (!a || !b) return null;
            const pt = bezier(a, b, p.t, nodeW);
            return p.bad ? (
              <circle key={p.id} cx={pt.x} cy={pt.y} r={6} className="fill-danger" />
            ) : (
              <circle key={p.id} cx={pt.x} cy={pt.y} r={3} className="fill-primary" opacity={0.85} />
            );
          })}

          {/* Nodes */}
          {layout.nodes.map(({ node }) => {
            const pos = positions.get(node.id) as Pos;
            const [schema, name] = splitName(node.id);
            const infected = sim.infectedAt[node.id] !== undefined;
            const shielded = !!sim.shielded[node.id];
            const isSource = node.id === cfg.source;
            // Which objects are reports is part of what you cannot know without the map.
            const isOutput = !fog && cfg.outputs.has(node.id);
            const inScan = scanSet?.has(node.id);
            const canClick = sim.phase !== 'over' && !isSource && !infected;
            return (
              <g
                key={node.id}
                style={{ transform: `translate(${pos.x}px, ${pos.y}px)`, transition: 'transform 1.3s cubic-bezier(0.2, 0.8, 0.2, 1)' }}
                className={cn(canClick ? 'cursor-pointer' : 'cursor-default', 'outline-none [&:focus-visible>rect.pn-frame]:stroke-ring')}
                role="button"
                tabIndex={0}
                aria-label={`${KIND_META[node.kind].label} ${node.id}${isOutput ? ', report' : ''}${infected ? ', infected' : ''}${shielded ? ', shielded' : ''}`}
                onClick={() => clickNode(node.id)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    clickNode(node.id);
                  }
                }}
              >
                <title>{node.id}</title>
                {isSource && sim.phase !== 'over' ? (
                  <rect x={-6} y={-6} width={nodeW + 12} height={NODE_H + 12} rx={10} className="pn-pulse fill-none stroke-danger" strokeWidth={2} />
                ) : null}
                <rect
                  width={nodeW}
                  height={NODE_H}
                  rx={7}
                  className={cn(
                    'pn-frame transition-colors',
                    infected ? 'fill-danger/25 stroke-danger' : shielded ? 'fill-success/15 stroke-success' : inScan ? 'fill-primary/15 stroke-primary' : 'fill-card stroke-border',
                  )}
                  strokeWidth={infected || shielded || inScan ? 2.2 : 1.2}
                />
                <rect width={5} height={NODE_H} rx={2} className={KIND_META[node.kind].bar} />
                <text x={14} y={17} className="fill-muted-foreground font-mono text-[10px]">
                  {schema ? `${schema}.`.slice(0, 26) : KIND_META[node.kind].label.toLowerCase()}
                </text>
                <text x={14} y={34} className={cn('font-mono text-[11px] font-semibold lg:text-[12.5px]', infected ? 'fill-danger' : 'fill-foreground')}>
                  {name.length > 21 ? `${name.slice(0, 20)}…` : name}
                </text>
                {isOutput ? (
                  <g transform={`translate(${nodeW - 22},-9)`}>
                    <rect width={30} height={16} rx={8} className={infected ? 'fill-danger' : 'fill-warning'} />
                    <text x={15} y={11.5} textAnchor="middle" className="fill-background font-mono text-[8.5px] font-bold">
                      RPT
                    </text>
                  </g>
                ) : null}
                {isSource ? (
                  <text x={nodeW / 2} y={-12} textAnchor="middle" className="fill-danger font-mono text-[10px] font-bold">
                    BAD DEPLOY
                  </text>
                ) : null}
                {shielded ? (
                  <g transform={`translate(${nodeW - 14},${NODE_H / 2})`}>
                    <path d="M0,-11 L9,-7 L9,1 C9,7 4,10 0,12 C-4,10 -9,7 -9,1 L-9,-7 Z" className="fill-success" />
                    <path d="M-4,0 L-1,3 L4,-3" fill="none" strokeWidth={2} className="stroke-success-foreground" />
                  </g>
                ) : null}
                {infected && !isSource ? (
                  <text x={nodeW - 12} y={30} textAnchor="middle" className="fill-danger text-[16px]">
                    ☠
                  </text>
                ) : null}
              </g>
            );
          })}

          {/* Bursts */}
          {sim.bursts.map((b) => {
            const pos = positions.get(b.node);
            if (!pos) return null;
            const k = b.age / BURST_LIFE;
            return (
              <g key={b.id} transform={`translate(${pos.x + nodeW / 2},${pos.y + NODE_H / 2})`} opacity={1 - k}>
                <circle r={20 + k * 70} fill="none" strokeWidth={3} className={b.tone === 'block' ? 'stroke-success' : 'stroke-danger'} />
                <text y={-30 - k * 30} textAnchor="middle" className={cn('font-mono text-[13px] font-black', b.tone === 'block' ? 'fill-success' : 'fill-danger')}>
                  {b.tone === 'block' ? 'BLOCKED' : 'CORRUPTED'}
                </text>
              </g>
            );
          })}
        </svg>
        </div>
      </div>

      <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-caption text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><Shield className="size-3.5 text-success" aria-hidden /> Tap a node to shield it</span>
        <span className="inline-flex items-center gap-1.5"><Skull className="size-3.5 text-danger" aria-hidden /> Corruption spreads down every arrow</span>
        <span className="inline-flex items-center gap-1.5"><Target className="size-3.5 text-warning" aria-hidden /> {fog ? 'Keep the reports clean' : 'Keep the RPT reports clean'}</span>
      </p>
    </div>
  );
}
