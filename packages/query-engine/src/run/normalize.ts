import type { CellValue, ResultColumn } from '@noesis/shared';

const NUMERIC = /^-?\d+(\.\d+)?$/;

function numberOrString(s: string): CellValue {
  if (!NUMERIC.test(s)) return s;
  const n = Number(s);
  const digits = s.replace(/^-/, '').replace('.', '').replace(/^0+(?=\d)/, '').length;
  return Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER && digits <= 15 ? n : s;
}

/** Normalises one driver value to a JSON cell (bigint/decimal precision, UTC ISO dates). */
export function normalizeCell(value: unknown, col: ResultColumn): CellValue {
  if (value === null || value === undefined) return null;
  switch (typeof value) {
    case 'boolean':
      return value;
    case 'number':
      return Number.isFinite(value) ? value : null;
    case 'bigint':
      return value <= BigInt(Number.MAX_SAFE_INTEGER) && value >= BigInt(Number.MIN_SAFE_INTEGER)
        ? Number(value)
        : value.toString();
    case 'string':
      return col.role === 'measure' || col.type === 'number' ? numberOrString(value) : value;
    default:
      break;
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const iso = value.toISOString();
    return col.type === 'date' ? iso.slice(0, 10) : iso;
  }
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(value)) return value.toString('utf8');
  return String(value);
}

export function normalizeRows(
  rows: readonly (readonly unknown[])[],
  columns: readonly ResultColumn[],
): CellValue[][] {
  return rows.map((r) =>
    columns.map((c, i) => normalizeCell(r[i], c)),
  );
}
