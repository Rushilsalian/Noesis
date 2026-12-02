import type { NumberFormat } from '@noesis/shared';

/**
 * Mirrors `DEFAULT_NUMBER_FORMAT` in @noesis/shared. Declared locally so this package (and the embed
 * SDK that bundles it) pulls no runtime code, such as Zod, from shared. escape.test.ts asserts they match.
 */
const DEFAULT_NUMBER_FORMAT: NumberFormat = {
  style: 'currency',
  currency: 'INR',
  notation: 'indian',
  compact: false,
  decimals: 2,
};

/** Shown for null, NaN and non-numeric input. */
export const EMPTY_VALUE = '—';

const SYMBOLS: Record<string, string> = { INR: '₹', USD: '$', EUR: '€' };

interface Unit {
  suffix: string;
  /** Magnitude at which the unit starts. */
  size: number;
}

/** Indian compact units: K (thousand), L (lakh = 1e5), Cr (crore = 1e7). */
const INDIAN_UNITS: readonly Unit[] = [
  { suffix: 'K', size: 1e3 },
  { suffix: 'L', size: 1e5 },
  { suffix: 'Cr', size: 1e7 },
];

const INTERNATIONAL_UNITS: readonly Unit[] = [
  { suffix: 'K', size: 1e3 },
  { suffix: 'M', size: 1e6 },
  { suffix: 'B', size: 1e9 },
  { suffix: 'T', size: 1e12 },
];

export interface FormatOptions {
  /** Drop trailing zeros in the fraction (used for axis labels: 1.5L, not 1.50L). */
  trimZeros?: boolean;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function groupingLocale(fmt: NumberFormat): string {
  return fmt.notation === 'indian' ? 'en-IN' : 'en-US';
}

function plain(abs: number, fmt: NumberFormat, decimals: number, trimZeros: boolean): string {
  return new Intl.NumberFormat(groupingLocale(fmt), {
    minimumFractionDigits: trimZeros ? 0 : decimals,
    maximumFractionDigits: decimals,
    useGrouping: true,
  }).format(abs);
}

function round(value: number, decimals: number): number {
  // Decimal-string shift avoids binary artefacts (1.005 -> 1.01). Values with an exponent fall back.
  const text = String(value);
  if (text.includes('e')) {
    const f = 10 ** decimals;
    return Math.round(value * f) / f;
  }
  const shifted = Math.round(Number(`${text}e${decimals}`));
  return Number(`${shifted}e-${decimals}`);
}

/** Picks the unit after rounding so 99,999.9 becomes 1L, not 100K. */
function pickUnit(abs: number, units: readonly Unit[], decimals: number): Unit | null {
  let chosen: Unit | null = null;
  for (const u of units) {
    if (abs >= u.size) chosen = u;
  }
  // Promote when rounding would reach the next unit.
  for (let i = 0; i < units.length - 1; i += 1) {
    const cur = units[i];
    const next = units[i + 1];
    if (cur && next && chosen === cur && round(abs / cur.size, decimals) * cur.size >= next.size) {
      chosen = next;
    }
  }
  return chosen;
}

/**
 * Formats a value per the shared `NumberFormat` contract.
 * - `notation: 'indian'` groups as 1,23,45,678 and compacts to K / L / Cr; `'international'` groups
 *   as 12,345,678 and compacts to K / M / B / T.
 * - `percent` treats the value as a ratio (0.256 -> 25.60%); compact does not apply to percent.
 * - Currency defaults to INR; the symbol is a fixed lookup so output is deterministic.
 * - Strings holding numbers (bigint/decimal results) are accepted; others return an em dash.
 */
export function formatNumber(
  value: number | string | null | undefined,
  format: NumberFormat = DEFAULT_NUMBER_FORMAT,
  options: FormatOptions = {},
): string {
  const n = toFiniteNumber(value);
  if (n === null) return EMPTY_VALUE;
  const trim = options.trimZeros === true;
  const decimals = format.decimals;

  if (format.style === 'percent') {
    const rounded = round(Math.abs(n * 100), decimals);
    const sign = n < 0 && rounded !== 0 ? '-' : '';
    return `${sign}${plain(rounded, format, decimals, trim)}%`;
  }

  const symbol = format.style === 'currency' ? (SYMBOLS[format.currency ?? 'INR'] ?? '') : '';
  const abs = Math.abs(n);

  let body: string;
  let negative: boolean;
  if (format.compact && abs >= 1e3) {
    const unit = pickUnit(abs, format.notation === 'indian' ? INDIAN_UNITS : INTERNATIONAL_UNITS, decimals);
    if (unit) {
      const scaled = round(abs / unit.size, decimals);
      body = `${plain(scaled, format, decimals, trim)}${unit.suffix}`;
      negative = n < 0 && scaled !== 0;
    } else {
      body = plain(round(abs, decimals), format, decimals, trim);
      negative = n < 0 && round(abs, decimals) !== 0;
    }
  } else {
    const rounded = round(abs, decimals);
    body = plain(rounded, format, decimals, trim);
    negative = n < 0 && rounded !== 0;
  }
  return `${negative ? '-' : ''}${symbol}${body}`;
}

/** Axis tick labels: always compact, at most one decimal, no trailing zeros. */
export function formatAxisValue(value: number | string | null | undefined, format: NumberFormat): string {
  if (format.style === 'percent') {
    return formatNumber(value, { ...format, decimals: Math.min(format.decimals, 1) }, { trimZeros: true });
  }
  return formatNumber(
    value,
    { ...format, compact: true, decimals: Math.min(format.decimals, 1) },
    { trimZeros: true },
  );
}
