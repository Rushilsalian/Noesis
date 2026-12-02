import type { CellValue, QueryResult, ResultColumn } from '@noesis/shared';

export type Grain = 'day' | 'week' | 'month' | 'quarter' | 'year';

export interface ResultShape {
  dimensions: { index: number; column: ResultColumn }[];
  measures: { index: number; column: ResultColumn }[];
}

export function shapeOf(result: QueryResult): ResultShape {
  const dimensions: ResultShape['dimensions'] = [];
  const measures: ResultShape['measures'] = [];
  result.columns.forEach((column, index) => {
    (column.role === 'dimension' ? dimensions : measures).push({ index, column });
  });
  return { dimensions, measures };
}

export function toNumber(cell: CellValue | undefined): number | null {
  if (typeof cell === 'number') return Number.isFinite(cell) ? cell : null;
  if (typeof cell === 'string' && cell.trim() !== '') {
    const n = Number(cell);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Category label: dates are trimmed to the query grain; null becomes an em dash. */
export function formatCategory(cell: CellValue | undefined, column: ResultColumn, grain?: Grain): string {
  if (cell === null || cell === undefined) return '—';
  const text = String(cell);
  if ((column.type === 'date' || column.type === 'datetime') && /^\d{4}-\d{2}-\d{2}/.test(text)) {
    switch (grain) {
      case 'year':
        return text.slice(0, 4);
      case 'quarter': {
        const month = Number(text.slice(5, 7));
        return `${text.slice(0, 4)}-Q${Math.floor((month - 1) / 3) + 1}`;
      }
      case 'month':
        return text.slice(0, 7);
      default:
        return text.slice(0, 10);
    }
  }
  return text;
}

export interface SeriesData {
  /** Result column key of the measure this series came from. */
  measureKey: string;
  name: string;
  values: (number | null)[];
}

export interface CartesianData {
  categories: string[];
  series: SeriesData[];
}

/**
 * 1 dimension: one series per measure. 2+ dimensions: the first is the category, the second
 * splits series (pivot); extra dimensions are summed away. Order of first appearance is kept.
 */
export function toCartesianData(result: QueryResult, grains: readonly (Grain | undefined)[] = []): CartesianData {
  const { dimensions, measures } = shapeOf(result);
  const catDim = dimensions[0];
  const splitDim = dimensions[1];
  if (!catDim) return { categories: [], series: [] };

  if (!splitDim) {
    const categories = result.rows.map((r) => formatCategory(r[catDim.index], catDim.column, grains[0]));
    const series = measures.map((m) => ({
      measureKey: m.column.key,
      name: m.column.label,
      values: result.rows.map((r) => toNumber(r[m.index])),
    }));
    return { categories, series };
  }

  const categories: string[] = [];
  const catIndex = new Map<string, number>();
  const seriesOrder: { key: string; measureKey: string; name: string }[] = [];
  const seriesIndex = new Map<string, number>();
  const cells = new Map<string, number | null>();
  const multi = measures.length > 1;

  for (const row of result.rows) {
    const cat = formatCategory(row[catDim.index], catDim.column, grains[0]);
    if (!catIndex.has(cat)) {
      catIndex.set(cat, categories.length);
      categories.push(cat);
    }
    const split = formatCategory(row[splitDim.index], splitDim.column, grains[1]);
    for (const m of measures) {
      const key = multi ? `${split}\u0000${m.column.key}` : split;
      if (!seriesIndex.has(key)) {
        seriesIndex.set(key, seriesOrder.length);
        seriesOrder.push({
          key,
          measureKey: m.column.key,
          name: multi ? `${split} · ${m.column.label}` : split,
        });
      }
      const v = toNumber(row[m.index]);
      const cellKey = `${cat}\u0001${key}`;
      const prev = cells.get(cellKey) ?? null;
      cells.set(cellKey, v === null ? prev : (prev ?? 0) + v);
    }
  }

  const series = seriesOrder.map((s) => ({
    measureKey: s.measureKey,
    name: s.name,
    values: categories.map((c) => cells.get(`${c}\u0001${s.key}`) ?? null),
  }));
  return { categories, series };
}

export interface Slice {
  name: string;
  value: number;
}

/** Pie data: first dimension and first measure; null and non-finite values are dropped. */
export function toSlices(result: QueryResult, grain?: Grain): Slice[] {
  const { dimensions, measures } = shapeOf(result);
  const dim = dimensions[0];
  const measure = measures[0];
  if (!dim || !measure) return [];
  const out: Slice[] = [];
  for (const row of result.rows) {
    const value = toNumber(row[measure.index]);
    if (value !== null) out.push({ name: formatCategory(row[dim.index], dim.column, grain), value });
  }
  return out;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
