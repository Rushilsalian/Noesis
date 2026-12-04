export interface Bin {
  /** Inclusive integer bounds. */
  min: number;
  max: number;
}

export interface Classing {
  /** Quantile bins over the positive values, ascending. May be fewer than requested. */
  bins: Bin[];
}

export const QUANTILE_CLASSES = 5;

/**
 * Quantile classes over the positive values. Zero is its own class (class 0) and is not part of the
 * quantiles. Bounds are integers because every metric is a count. Duplicate upper bounds collapse,
 * so heavily tied data yields fewer than `k` bins.
 */
export function buildClassing(values: readonly number[], k: number = QUANTILE_CLASSES): Classing {
  const positives = values.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  const n = positives.length;
  if (n === 0) return { bins: [] };
  const bins: Bin[] = [];
  let prev = 0;
  for (let i = 1; i <= k; i += 1) {
    const idx = Math.min(n - 1, Math.max(0, Math.ceil((i * n) / k) - 1));
    const upper = Math.ceil(positives[idx] as number);
    if (upper <= prev) continue;
    bins.push({ min: prev + 1, max: upper });
    prev = upper;
  }
  return { bins };
}

/** 0 for zero, otherwise 1..bins.length. */
export function classify(value: number, classing: Classing): number {
  if (!(value > 0)) return 0;
  const bins = classing.bins;
  for (let i = 0; i < bins.length; i += 1) {
    if (value <= (bins[i] as Bin).max) return i + 1;
  }
  return bins.length;
}

/** Schematic sequential tokens: index 0 is the zero class, 1..5 the quantile classes (`--seq-2..7`, spec 4.2). */
export const CLASS_TOKENS: readonly string[] = ['seq-2', 'seq-3', 'seq-4', 'seq-5', 'seq-6', 'seq-7'];

export function classToken(cls: number): string {
  return CLASS_TOKENS[Math.min(cls, CLASS_TOKENS.length - 1)] as string;
}

/** CSS colour for DOM swatches, composited like the map fill (opacity over the land colour); follows light and dark. */
export function classColor(cls: number, opacityPercent: number = 72): string {
  return `color-mix(in srgb, var(--${classToken(cls)}) ${opacityPercent}%, var(--map-land))`;
}

export interface LegendEntry {
  cls: number;
  color: string;
  label: string;
}

export function legendEntries(classing: Classing, fmt: (n: number) => string = String): LegendEntry[] {
  const out: LegendEntry[] = [{ cls: 0, color: classColor(0), label: '0' }];
  classing.bins.forEach((b, i) => {
    out.push({
      cls: i + 1,
      color: classColor(i + 1),
      label: b.min === b.max ? fmt(b.min) : `${fmt(b.min)} to ${fmt(b.max)}`,
    });
  });
  return out;
}
