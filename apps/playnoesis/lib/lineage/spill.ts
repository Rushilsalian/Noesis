import type { GraphIndex } from './graph';
import { downstream } from './graph';
import type { LineageEdge } from './types';

/**
 * "Contain the spill": a bad deploy at `source` corrupts data that flows down the lineage graph.
 * Infected nodes emit corrupt packets on every outgoing flow edge; shielded nodes stop them.
 * Pure functions: the board calls stepSpill once per animation frame.
 */

export const BAD_TRAVEL = 2.8; // seconds for a corrupt packet to cross one edge
export const OK_TRAVEL = 2.1;
export const INCUBATION = 0.9; // seconds an infected node waits before spreading
export const AMBIENT_RATE = 0.32; // healthy packets per second per edge
export const BURST_LIFE = 0.9;

export interface SpillConfig {
  readonly edges: readonly LineageEdge[];
  readonly outByNode: ReadonlyMap<string, readonly number[]>;
  readonly source: string;
  /** Reports and jobs at the end of the line: what the player protects. */
  readonly outputs: ReadonlySet<string>;
  readonly budget: number;
}

export interface Packet {
  readonly id: number;
  readonly edge: number;
  readonly t: number;
  readonly bad: boolean;
}

export interface Burst {
  readonly id: number;
  readonly node: string;
  readonly age: number;
  readonly tone: 'infect' | 'block';
}

export interface SpillState {
  readonly phase: 'prep' | 'live' | 'over';
  readonly prepLeft: number;
  readonly clock: number;
  readonly infectedAt: Readonly<Record<string, number>>;
  readonly emitted: Readonly<Record<string, true>>;
  readonly shielded: Readonly<Record<string, true>>;
  readonly revealed: Readonly<Record<number, true>>;
  readonly packets: readonly Packet[];
  readonly bursts: readonly Burst[];
  readonly blocked: number;
  readonly nextId: number;
}

/** Data and call flow edges (foreign keys carry no data). */
export function flowEdges(edges: readonly LineageEdge[]): LineageEdge[] {
  return edges.filter((e) => e.kind !== 'fk');
}

export function outputsFrom(index: GraphIndex, source: string): Set<string> {
  const result = new Set<string>();
  for (const id of downstream(index, source)) {
    const out = (index.out.get(id) ?? []).filter((e) => e.kind !== 'fk');
    if (out.length === 0) result.add(id);
  }
  return result;
}

/**
 * Minimum number of nodes (excluding the source) whose removal disconnects the source from every
 * output: unit-capacity max-flow with node splitting.
 */
export function minVertexCut(edges: readonly LineageEdge[], source: string, outputs: ReadonlySet<string>): number {
  const nodes = new Set<string>([source]);
  for (const e of edges) {
    nodes.add(e.from);
    nodes.add(e.to);
  }
  const INF = 1e9;
  const ids = new Map<string, number>();
  let n = 0;
  const id = (key: string) => {
    let v = ids.get(key);
    if (v === undefined) {
      v = n++;
      ids.set(key, v);
    }
    return v;
  };
  const cap = new Map<number, Map<number, number>>();
  const add = (a: number, b: number, c: number) => {
    if (!cap.has(a)) cap.set(a, new Map());
    if (!cap.has(b)) cap.set(b, new Map());
    cap.get(a)!.set(b, (cap.get(a)!.get(b) ?? 0) + c);
    if (!cap.get(b)!.has(a)) cap.get(b)!.set(a, 0);
  };
  for (const v of nodes) add(id(`${v}:in`), id(`${v}:out`), v === source ? INF : 1);
  for (const e of edges) add(id(`${e.from}:out`), id(`${e.to}:in`), INF);
  const sink = id('__sink__');
  for (const o of outputs) add(id(`${o}:out`), sink, INF);
  const s = id(`${source}:in`);

  let flow = 0;
  for (;;) {
    const prev = new Map<number, number>([[s, -1]]);
    const queue = [s];
    while (queue.length && !prev.has(sink)) {
      const u = queue.shift() as number;
      for (const [v, c] of cap.get(u) ?? []) {
        if (c > 0 && !prev.has(v)) {
          prev.set(v, u);
          queue.push(v);
        }
      }
    }
    if (!prev.has(sink)) break;
    let push = INF;
    for (let v = sink; v !== s; v = prev.get(v) as number) {
      const u = prev.get(v) as number;
      push = Math.min(push, cap.get(u)!.get(v)!);
    }
    for (let v = sink; v !== s; v = prev.get(v) as number) {
      const u = prev.get(v) as number;
      cap.get(u)!.set(v, cap.get(u)!.get(v)! - push);
      cap.get(v)!.set(u, cap.get(v)!.get(u)! + push);
    }
    flow += push;
    if (flow >= INF) break;
  }
  return flow;
}

export function makeSpillConfig(index: GraphIndex, edges: readonly LineageEdge[], source: string, slack: number): SpillConfig {
  const flow = flowEdges(edges);
  const outByNode = new Map<string, number[]>();
  flow.forEach((e, i) => {
    const list = outByNode.get(e.from) ?? [];
    list.push(i);
    outByNode.set(e.from, list);
  });
  const outputs = outputsFrom(index, source);
  return { edges: flow, outByNode, source, outputs, budget: minVertexCut(flow, source, outputs) + slack };
}

export function initSpill(prepSeconds: number): SpillState {
  return {
    phase: 'prep',
    prepLeft: prepSeconds,
    clock: 0,
    infectedAt: {},
    emitted: {},
    shielded: {},
    revealed: {},
    packets: [],
    bursts: [],
    blocked: 0,
    nextId: 1,
  };
}

export function shieldsUsed(s: SpillState): number {
  return Object.keys(s.shielded).length;
}

/** Toggle a shield. Not on the source or an infected node, and only within budget. */
export function toggleShield(s: SpillState, cfg: SpillConfig, node: string): SpillState {
  if (s.phase === 'over' || node === cfg.source || s.infectedAt[node] !== undefined) return s;
  if (s.shielded[node]) {
    if (s.phase === 'live') return s; // once deployed in a live spill, a shield stays
    const next = { ...s.shielded };
    delete next[node];
    return { ...s, shielded: next };
  }
  if (shieldsUsed(s) >= cfg.budget) return s;
  return { ...s, shielded: { ...s.shielded, [node]: true } };
}

export function stepSpill(s: SpillState, cfg: SpillConfig, dt: number, rand: () => number = Math.random): SpillState {
  if (s.phase === 'over') return s;
  let nextId = s.nextId;
  let phase: SpillState['phase'] = s.phase;
  let prepLeft = s.prepLeft;
  const clock = s.clock + dt;
  let infectedAt = s.infectedAt;
  let emitted = s.emitted;
  let revealed = s.revealed;
  let blocked = s.blocked;
  const bursts: Burst[] = s.bursts.map((b) => ({ ...b, age: b.age + dt })).filter((b) => b.age < BURST_LIFE);
  const packets: Packet[] = [];

  if (phase === 'prep') {
    prepLeft = Math.max(0, prepLeft - dt);
    if (prepLeft === 0) {
      phase = 'live';
      infectedAt = { ...infectedAt, [cfg.source]: clock };
      bursts.push({ id: nextId++, node: cfg.source, age: 0, tone: 'infect' });
    }
  }

  // Healthy background traffic (skipped on edges out of infected or shielded nodes).
  cfg.edges.forEach((e, i) => {
    if (infectedAt[e.from] !== undefined || s.shielded[e.from]) return;
    if (rand() < AMBIENT_RATE * dt) packets.push({ id: nextId++, edge: i, t: 0, bad: false });
  });

  // Infected nodes spread after incubation.
  for (const [node, at] of Object.entries(infectedAt)) {
    if (emitted[node] || clock - at < INCUBATION) continue;
    emitted = { ...emitted, [node]: true };
    for (const i of cfg.outByNode.get(node) ?? []) {
      packets.push({ id: nextId++, edge: i, t: 0, bad: true });
      revealed = { ...revealed, [i]: true };
    }
  }

  for (const p of s.packets) {
    const t = p.t + dt / (p.bad ? BAD_TRAVEL : OK_TRAVEL);
    if (t < 1) {
      packets.push({ ...p, t });
      continue;
    }
    if (!p.bad) continue;
    const target = cfg.edges[p.edge]?.to as string;
    if (s.shielded[target]) {
      blocked++;
      bursts.push({ id: nextId++, node: target, age: 0, tone: 'block' });
    } else if (infectedAt[target] === undefined) {
      infectedAt = { ...infectedAt, [target]: clock };
      bursts.push({ id: nextId++, node: target, age: 0, tone: 'infect' });
    }
  }

  if (phase === 'live') {
    const pending = Object.keys(infectedAt).some((n) => !emitted[n]);
    if (!pending && !packets.some((p) => p.bad)) phase = 'over';
  }

  return { phase, prepLeft, clock, infectedAt, emitted, shielded: s.shielded, revealed, packets, bursts, blocked, nextId };
}

export function spillResult(s: SpillState, cfg: SpillConfig): { safe: number; lost: number; total: number } {
  const total = cfg.outputs.size;
  const lost = [...cfg.outputs].filter((o) => s.infectedAt[o] !== undefined).length;
  return { safe: total - lost, lost, total };
}

/** Run a spill to the end with the given shields (no ambient traffic); used by tests and hints. */
export function simulate(cfg: SpillConfig, shields: readonly string[]): { safe: number; total: number } {
  let s = initSpill(0);
  for (const n of shields) s = toggleShield(s, cfg, n);
  for (let i = 0; i < 2000 && s.phase !== 'over'; i++) s = stepSpill(s, cfg, 0.05, () => 1);
  return spillResult(s, cfg);
}
