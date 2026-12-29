/** Ranks by share of all stars, lowest first. The first star already leaves Rookie. */
const RANKS = [
  { name: 'Rookie', from: 0 },
  { name: 'Analyst', from: 0 },
  { name: 'Data Detective', from: 0.3 },
  { name: 'Principal Detective', from: 0.6 },
  { name: 'Clarity Legend', from: 0.9 },
] as const;

const starsNeeded = (i: number, max: number) => (i === 0 ? 0 : Math.max(1, Math.ceil(RANKS[i]!.from * max - 1e-9)));

export interface RankProgress {
  readonly name: string;
  /** The next rank and how many stars are missing; null at the top. */
  readonly next: { readonly name: string; readonly stars: number } | null;
  /** Progress from this rank to the next, 0 to 1. */
  readonly share: number;
}

export function rankProgress(stars: number, max: number): RankProgress {
  let at = 0;
  for (let i = 1; i < RANKS.length; i++) if (max > 0 && stars >= starsNeeded(i, max)) at = i;
  const next = RANKS[at + 1];
  if (!next) return { name: RANKS[at]!.name, next: null, share: 1 };
  const from = starsNeeded(at, max);
  const to = starsNeeded(at + 1, max);
  return { name: RANKS[at]!.name, next: { name: next.name, stars: to - stars }, share: to > from ? (stars - from) / (to - from) : 0 };
}

export const rankFor = (stars: number, max: number): string => rankProgress(stars, max).name;
