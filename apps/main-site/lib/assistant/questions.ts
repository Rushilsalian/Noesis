/** Docs-guide question drawing (spec §5). Deterministic for a seed. */
import type { QuestionPools } from './schemas';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Exact glob > longest "prefix*" glob > "*". */
function poolFor(pools: QuestionPools, route: string): readonly string[] | null {
  const exact = pools[route];
  if (exact) return exact;
  let bestGlob: string | null = null;
  for (const glob of Object.keys(pools)) {
    if (glob === '*' || !glob.endsWith('*')) continue;
    if (route.startsWith(glob.slice(0, -1)) && (bestGlob === null || glob.length > bestGlob.length)) bestGlob = glob;
  }
  if (bestGlob) return pools[bestGlob] ?? null;
  return pools['*'] ?? null;
}

/** Up to `n` distinct FAQ ids for the route; tops up from the "*" pool if the route pool is small. */
export function drawQuestions(pools: QuestionPools, route: string, seed: number, n: number): string[] {
  const rng = mulberry32(seed);
  const picked: string[] = [];
  const seen = new Set<string>();
  const primary = poolFor(pools, route);
  for (const pool of [primary, pools['*']]) {
    if (!pool) continue;
    const candidates = [...new Set(pool)].filter((id) => !seen.has(id));
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = candidates[i] as string;
      candidates[i] = candidates[j] as string;
      candidates[j] = tmp;
    }
    for (const id of candidates) {
      if (picked.length >= n) break;
      picked.push(id);
      seen.add(id);
    }
  }
  return picked;
}
