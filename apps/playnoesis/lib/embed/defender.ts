/**
 * "Tenant defender": rows stream from the customer database through the Noesis gateway to each
 * customer's dashboard, while attacks ride the same pipe. Defence modules in the gateway's slots
 * block attacks; the Tenant Filter routes every row to its own tenant. Pure functions per frame.
 */

export type ModuleId = 'tenant-filter' | 'signed-token' | 'origins' | 'short-ttl' | 'read-only' | 'row-cap';
export type EnemyId = 'tamper' | 'origin' | 'replay' | 'drop' | 'bomb';

export interface ModuleDef {
  readonly name: string;
  readonly what: string;
  readonly blocks: EnemyId | null;
}

export const MODULES: Readonly<Record<ModuleId, ModuleDef>> = {
  'tenant-filter': {
    name: 'Tenant filter',
    what: 'Injects WHERE tenant = $1 on the server, so every row reaches only its own customer.',
    blocks: null,
  },
  'signed-token': {
    name: 'Signed token',
    what: 'The tenant is sealed in a token your server mints. URL and page edits change nothing.',
    blocks: 'tamper',
  },
  origins: {
    name: 'Allowed origins',
    what: 'Only sites on your allowlist may render the embed.',
    blocks: 'origin',
  },
  'short-ttl': {
    name: '15-min tokens',
    what: 'Tokens expire within 15 minutes; getToken refreshes them, so a leaked one dies fast.',
    blocks: 'replay',
  },
  'read-only': {
    name: 'Read-only user',
    what: 'Embed connects with a read-only database user. Writes are impossible.',
    blocks: 'drop',
  },
  'row-cap': {
    name: 'Timeout + row cap',
    what: 'Statement timeouts and row caps stop a runaway query from melting the database.',
    blocks: 'bomb',
  },
};

export interface EnemyDef {
  readonly name: string;
  readonly tag: string;
  readonly damage: number;
  readonly intel: string;
}

export const ENEMIES: Readonly<Record<EnemyId, EnemyDef>> = {
  tamper: {
    name: 'Tenant tamper',
    tag: '?tenant=102',
    damage: 14,
    intel: 'Someone edits the tenant in the URL to read another customer’s data. Counter it with a signed token.',
  },
  origin: {
    name: 'Rogue site',
    tag: 'evil.example',
    damage: 12,
    intel: 'A copied embed on a site you never approved. Counter it with Allowed origins.',
  },
  replay: {
    name: 'Leaked token',
    tag: 'token · 7 days old',
    damage: 12,
    intel: 'An old token found in a log is replayed. Counter it with 15-minute tokens and getToken refresh.',
  },
  drop: {
    name: 'Write attack',
    tag: 'DROP TABLE',
    damage: 20,
    intel: 'A crafted request tries to write to your database. Counter it with a read-only database user.',
  },
  bomb: {
    name: 'Query bomb',
    tag: 'SELECT * · 40M rows',
    damage: 16,
    intel: 'A huge unbounded query tries to stall your database. Counter it with timeouts and row caps.',
  },
};

export interface WaveDef {
  readonly rows: number;
  readonly enemies: readonly EnemyId[];
  readonly perEnemy: number;
  readonly seconds: number;
}

export function wavesFor(difficulty: 'Easy' | 'Medium' | 'Hard'): WaveDef[] {
  if (difficulty === 'Easy') {
    return [
      { rows: 14, enemies: [], perEnemy: 0, seconds: 13 },
      { rows: 14, enemies: ['tamper'], perEnemy: 4, seconds: 14 },
      { rows: 16, enemies: ['tamper', 'origin'], perEnemy: 3, seconds: 15 },
    ];
  }
  if (difficulty === 'Medium') {
    return [
      { rows: 14, enemies: [], perEnemy: 0, seconds: 12 },
      { rows: 14, enemies: ['tamper'], perEnemy: 4, seconds: 13 },
      { rows: 16, enemies: ['origin', 'replay'], perEnemy: 3, seconds: 14 },
      { rows: 18, enemies: ['tamper', 'replay', 'drop'], perEnemy: 3, seconds: 15 },
    ];
  }
  return [
    { rows: 14, enemies: [], perEnemy: 0, seconds: 11 },
    { rows: 16, enemies: ['tamper', 'origin'], perEnemy: 3, seconds: 12 },
    { rows: 16, enemies: ['replay', 'bomb'], perEnemy: 3, seconds: 12 },
    { rows: 18, enemies: ['drop', 'origin', 'tamper'], perEnemy: 3, seconds: 13 },
    { rows: 20, enemies: ['bomb', 'drop', 'replay', 'tamper'], perEnemy: 3, seconds: 14 },
  ];
}

export function slotsFor(difficulty: 'Easy' | 'Medium' | 'Hard'): number {
  return difficulty === 'Easy' ? 3 : difficulty === 'Medium' ? 4 : 5;
}

/** Positions of the slots along the pipe (0 = database, 1 = splitter). */
export function slotPositions(count: number): number[] {
  return Array.from({ length: count }, (_, i) => 0.24 + (i * 0.62) / Math.max(1, count - 1));
}

export const PIPE_TIME = 4.6;
export const BRANCH_TIME = 1.3;
export const LEAK_DAMAGE = 5;
/** Wave 1 has no defences on purpose: leaks there teach, they should not decide the run. */
export const TUTORIAL_LEAK_DAMAGE = 2;

export interface Spawn {
  readonly at: number;
  readonly kind: 'row' | EnemyId;
  readonly tenant: number;
  readonly amount: number;
}

export interface Flyer {
  readonly id: number;
  readonly kind: 'row' | EnemyId;
  readonly tenant: number;
  readonly amount: number;
  readonly x: number;
  /** Branch progress once past the splitter; -1 while in the pipe. */
  readonly b: number;
  readonly dest: number;
}

export interface Burst {
  readonly id: number;
  readonly at: { readonly kind: 'slot'; readonly index: number } | { readonly kind: 'dash'; readonly index: number };
  readonly tone: 'block' | 'leak' | 'hit' | 'ok';
  readonly age: number;
}

export interface DefenderState {
  readonly phase: 'build' | 'live' | 'between' | 'won' | 'lost';
  readonly wave: number;
  readonly clock: number;
  readonly queue: readonly Spawn[];
  readonly flyers: readonly Flyer[];
  readonly bursts: readonly Burst[];
  readonly slots: readonly (ModuleId | null)[];
  readonly trust: number;
  readonly delivered: readonly number[];
  readonly leaks: number;
  readonly hits: number;
  readonly blocked: number;
  readonly score: number;
  readonly nextId: number;
}

export function initDefender(slotCount: number, tenants: number): DefenderState {
  return {
    phase: 'build',
    wave: 0,
    clock: 0,
    queue: [],
    flyers: [],
    bursts: [],
    slots: Array.from({ length: slotCount }, () => null),
    trust: 100,
    delivered: Array.from({ length: tenants }, () => 0),
    leaks: 0,
    hits: 0,
    blocked: 0,
    score: 0,
    nextId: 1,
  };
}

/** Deterministic wave schedule, so the same level plays the same way. */
export function scheduleWave(wave: WaveDef, amounts: readonly number[], tenants: number, seed: number): Spawn[] {
  let h = seed * 2654435761;
  const rnd = () => {
    h = (h * 1103515245 + 12345) >>> 0;
    return h / 4294967296;
  };
  const spawns: Spawn[] = [];
  for (let i = 0; i < wave.rows; i++) {
    spawns.push({
      at: (i / wave.rows) * wave.seconds + rnd() * 0.4,
      kind: 'row',
      tenant: Math.floor(rnd() * tenants),
      amount: amounts[i % Math.max(1, amounts.length)] ?? 10_000,
    });
  }
  wave.enemies.forEach((enemy, e) => {
    for (let k = 0; k < wave.perEnemy; k++) {
      spawns.push({
        at: 1.5 + ((k * wave.enemies.length + e) / (wave.perEnemy * wave.enemies.length)) * (wave.seconds - 2) + rnd() * 0.5,
        kind: enemy,
        tenant: Math.floor(rnd() * tenants),
        amount: 0,
      });
    }
  });
  return spawns.sort((a, b) => a.at - b.at);
}

export function startWave(s: DefenderState, wave: WaveDef, amounts: readonly number[], tenants: number): DefenderState {
  return { ...s, phase: 'live', clock: 0, queue: scheduleWave(wave, amounts, tenants, s.wave + 1) };
}

export function placeModule(s: DefenderState, slot: number, module: ModuleId | null): DefenderState {
  if (s.phase === 'won' || s.phase === 'lost') return s;
  const slots = s.slots.map((m) => (m === module ? null : m));
  slots[slot] = module;
  return { ...s, slots };
}

export function stepDefender(s: DefenderState, dt: number, waveCount: number, rand: () => number = Math.random): DefenderState {
  if (s.phase !== 'live') return s;
  const clock = s.clock + dt;
  let nextId = s.nextId;
  let { trust, leaks, hits, blocked, score } = s;
  const delivered = [...s.delivered];
  const tenants = delivered.length;
  const bursts: Burst[] = s.bursts.map((b) => ({ ...b, age: b.age + dt })).filter((b) => b.age < 0.9);
  const positions = slotPositions(s.slots.length);
  const filtered = s.slots.includes('tenant-filter');

  const queue = [...s.queue];
  const flyers: Flyer[] = [];
  while (queue.length && (queue[0] as Spawn).at <= clock) {
    const sp = queue.shift() as Spawn;
    flyers.push({ id: nextId++, kind: sp.kind, tenant: sp.tenant, amount: sp.amount, x: 0, b: -1, dest: 0 });
  }

  for (const f of s.flyers) {
    if (f.b < 0) {
      const x = f.x + dt / PIPE_TIME;
      // Crossing a slot whose module blocks this attack destroys it.
      let killed = false;
      if (f.kind !== 'row') {
        positions.forEach((p, i) => {
          const m = s.slots[i];
          if (!killed && m && MODULES[m].blocks === f.kind && f.x < p && x >= p) {
            killed = true;
            blocked++;
            score += 15;
            bursts.push({ id: nextId++, at: { kind: 'slot', index: i }, tone: 'block', age: 0 });
          }
        });
      }
      if (killed) continue;
      if (x < 1) {
        flyers.push({ ...f, x });
        continue;
      }
      const dest = f.kind === 'row' && filtered ? f.tenant : Math.floor(rand() * tenants);
      flyers.push({ ...f, x: 1, b: 0, dest });
      continue;
    }
    const b = f.b + dt / BRANCH_TIME;
    if (b < 1) {
      flyers.push({ ...f, b });
      continue;
    }
    if (f.kind === 'row') {
      if (f.dest === f.tenant) {
        delivered[f.dest] = (delivered[f.dest] ?? 0) + f.amount;
        score += 5;
        bursts.push({ id: nextId++, at: { kind: 'dash', index: f.dest }, tone: 'ok', age: 0 });
      } else {
        leaks++;
        trust -= s.wave === 0 ? TUTORIAL_LEAK_DAMAGE : LEAK_DAMAGE;
        bursts.push({ id: nextId++, at: { kind: 'dash', index: f.dest }, tone: 'leak', age: 0 });
      }
    } else {
      hits++;
      trust -= ENEMIES[f.kind].damage;
      bursts.push({ id: nextId++, at: { kind: 'dash', index: f.dest }, tone: 'hit', age: 0 });
    }
  }

  trust = Math.max(0, trust);
  let phase: DefenderState['phase'] = 'live';
  if (trust === 0) phase = 'lost';
  else if (queue.length === 0 && flyers.length === 0) phase = s.wave + 1 >= waveCount ? 'won' : 'between';
  const wave = phase === 'between' ? s.wave + 1 : s.wave;
  return { ...s, phase, wave, clock, queue, flyers, bursts, trust, delivered, leaks, hits, blocked, score, nextId };
}
