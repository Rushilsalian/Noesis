import { describe, expect, it } from 'vitest';
import { DEFAULT_NUMBER_FORMAT, type QueryResult } from '@noesis/shared';
import {
  buildAreaOption,
  buildBarOption,
  buildComboOption,
  buildLineOption,
  buildOption,
  buildPieOption,
  describeChart,
  tooltipHtml,
  type ChartSpecInput,
} from './options';
import { darkTheme, lightTheme, resolveTheme, resolveToken, defaultTheme } from './theme';
import { categorical, darkColors, lightColors, sequential } from '@noesis/ui/tokens';
import { kpiParts, tableCell } from './views';
import { formatCategory } from './data';

const DS = '00000000-0000-4000-8000-000000000001';

function spec(over: Partial<ChartSpecInput> & { type: ChartSpecInput['type'] }): ChartSpecInput {
  return {
    title: 'Revenue',
    query: { datasetId: DS, dimensions: [{ field: 'month', grain: 'month' }], measures: ['revenue'], filters: [], sort: [], limit: 500 },
    viz: { stacked: false, horizontal: false, showLegend: true, valueFormat: DEFAULT_NUMBER_FORMAT },
    ...over,
  };
}

const monthly: QueryResult = {
  columns: [
    { key: 'month', label: 'Month', role: 'dimension', type: 'date' },
    { key: 'revenue', label: 'Revenue', role: 'measure', type: 'measure' },
    { key: 'orders', label: 'Orders', role: 'measure', type: 'measure' },
  ],
  rows: [
    ['2026-01-01', 100000, 10],
    ['2026-02-01', '250000', 20],
    ['2026-03-01', null, 30],
  ],
  rowCount: 3,
  truncated: false,
  cache: 'miss',
  durationMs: 5,
};

const split: QueryResult = {
  columns: [
    { key: 'month', label: 'Month', role: 'dimension', type: 'date' },
    { key: 'region', label: 'Region', role: 'dimension', type: 'string' },
    { key: 'revenue', label: 'Revenue', role: 'measure', type: 'measure' },
  ],
  rows: [
    ['2026-01-01', 'North', 1],
    ['2026-01-01', 'South', 2],
    ['2026-02-01', 'North', 3],
  ],
  rowCount: 3,
  truncated: false,
  cache: 'miss',
  durationMs: 5,
};

interface Loose {
  series: { type: string; name: string; data: unknown[]; stack?: string; areaStyle?: unknown; yAxisIndex?: number }[];
  xAxis: { type: string; data?: string[]; inverse?: boolean };
  yAxis: unknown;
  legend?: unknown;
  color: string[];
  aria: { enabled: boolean };
  tooltip: { trigger: string; formatter: (p: unknown) => string };
}
const loose = (o: unknown): Loose => o as Loose;

describe('bar', () => {
  it('maps dimension to categories and measures to series', () => {
    const o = loose(buildBarOption(spec({ type: 'bar' }), monthly, lightTheme));
    expect(o.xAxis.data).toEqual(['2026-01', '2026-02', '2026-03']);
    expect(o.series.map((s) => [s.type, s.name])).toEqual([
      ['bar', 'Revenue'],
      ['bar', 'Orders'],
    ]);
    expect(o.series[0]?.data).toEqual([100000, 250000, null]);
    expect(o.color).toEqual([...lightTheme.palette]);
    expect(o.aria.enabled).toBe(true);
  });

  it('stacks when asked', () => {
    const s = spec({ type: 'bar', viz: { ...spec({ type: 'bar' }).viz, stacked: true } });
    expect(loose(buildBarOption(s, monthly, lightTheme)).series.every((x) => x.stack === 'total')).toBe(true);
  });

  it('swaps axes when horizontal and reverses the category order', () => {
    const s = spec({ type: 'bar', viz: { ...spec({ type: 'bar' }).viz, horizontal: true } });
    const o = loose(buildBarOption(s, monthly, lightTheme));
    expect(o.xAxis.type).toBe('value');
    expect((o.yAxis as { type: string; inverse: boolean }).type).toBe('category');
    expect((o.yAxis as { inverse: boolean }).inverse).toBe(true);
  });

  it('pivots a second dimension into series, filling gaps with null', () => {
    const s = spec({
      type: 'bar',
      query: { ...spec({ type: 'bar' }).query, dimensions: [{ field: 'month', grain: 'month' }, { field: 'region' }] },
    });
    const o = loose(buildBarOption(s, split, lightTheme));
    expect(o.xAxis.data).toEqual(['2026-01', '2026-02']);
    expect(o.series.map((x) => x.name)).toEqual(['North', 'South']);
    expect(o.series[0]?.data).toEqual([1, 3]);
    expect(o.series[1]?.data).toEqual([2, null]);
  });

  it('hides the legend when showLegend is false or there is one series', () => {
    const off = spec({ type: 'bar', viz: { ...spec({ type: 'bar' }).viz, showLegend: false } });
    expect(loose(buildBarOption(off, monthly, lightTheme)).legend).toBeUndefined();
    const one = { ...monthly, columns: monthly.columns.slice(0, 2), rows: monthly.rows.map((r) => r.slice(0, 2)) };
    expect(loose(buildBarOption(spec({ type: 'bar' }), one, lightTheme)).legend).toBeUndefined();
    expect(loose(buildBarOption(spec({ type: 'bar' }), monthly, lightTheme)).legend).toBeDefined();
  });

  it('formats axis and tooltip values with the INR format', () => {
    const o = loose(buildBarOption(spec({ type: 'bar' }), monthly, lightTheme));
    const axis = o.yAxis as { axisLabel: { formatter: (v: number) => string } };
    expect(axis.axisLabel.formatter(250000)).toBe('₹2.5L');
    const html = o.tooltip.formatter([{ axisValueLabel: '2026-01', seriesName: 'Revenue', value: 12345678, marker: '' }]);
    expect(html).toContain('₹1,23,45,678.00');
  });
});

describe('line and area', () => {
  it('line has no area style', () => {
    const o = loose(buildLineOption(spec({ type: 'line' }), monthly, lightTheme));
    expect(o.series.every((s) => s.type === 'line' && s.areaStyle === undefined)).toBe(true);
    expect(o.tooltip.trigger).toBe('axis');
  });
  it('area adds an area style and honours stacking', () => {
    const s = spec({ type: 'area', viz: { ...spec({ type: 'area' }).viz, stacked: true } });
    const o = loose(buildAreaOption(s, monthly, lightTheme));
    expect(o.series.every((x) => x.areaStyle !== undefined && x.stack === 'total')).toBe(true);
  });
});

describe('pie and donut', () => {
  const pieResult: QueryResult = {
    columns: [
      { key: 'region', label: 'Region', role: 'dimension', type: 'string' },
      { key: 'revenue', label: 'Revenue', role: 'measure', type: 'measure' },
    ],
    rows: [
      ['North', 60],
      ['South', 40],
      ['East', null],
    ],
    rowCount: 3,
    truncated: false,
    cache: 'miss',
    durationMs: 1,
  };
  const q = { ...spec({ type: 'pie' }).query, dimensions: [{ field: 'region' }] };

  it('builds slices and drops null values', () => {
    const o = loose(buildPieOption(spec({ type: 'pie', query: q }), pieResult, lightTheme));
    expect(o.series[0]?.data).toEqual([
      { name: 'North', value: 60 },
      { name: 'South', value: 40 },
    ]);
    expect((o.series[0] as unknown as { radius: string[] }).radius[0]).toBe('0%');
  });

  it('donut has an inner radius', () => {
    const o = loose(buildPieOption(spec({ type: 'donut', query: q }), pieResult, lightTheme));
    expect((o.series[0] as unknown as { radius: string[] }).radius[0]).toBe('48%');
    expect(o.tooltip.trigger).toBe('item');
  });

  it('tooltip shows value and percent, escaping labels', () => {
    const html = tooltipHtml({ name: '<img src=x onerror=alert(1)>', value: 60, percent: 60 }, DEFAULT_NUMBER_FORMAT);
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
    expect(html).toContain('(60.0%)');
  });
});

describe('combo', () => {
  const s = spec({
    type: 'combo',
    viz: {
      ...spec({ type: 'combo' }).viz,
      series: [
        { measure: 'revenue', as: 'bar', axis: 'left' },
        { measure: 'orders', as: 'line', axis: 'right' },
      ],
    },
  });

  it('maps series type and axis index, with a second value axis', () => {
    const o = loose(buildComboOption(s, monthly, lightTheme));
    expect(o.series.map((x) => [x.type, x.yAxisIndex])).toEqual([
      ['bar', 0],
      ['line', 1],
    ]);
    expect(Array.isArray(o.yAxis) && o.yAxis.length).toBe(2);
  });

  it('uses a single axis when everything is on the left, and defaults unconfigured measures to bars', () => {
    const left = spec({
      type: 'combo',
      viz: { ...s.viz, series: [{ measure: 'revenue', as: 'line', axis: 'left' }] },
    });
    const o = loose(buildComboOption(left, monthly, lightTheme));
    expect(Array.isArray(o.yAxis)).toBe(false);
    expect(o.series.map((x) => x.type)).toEqual(['line', 'bar']);
  });
});

describe('buildOption dispatch and descriptions', () => {
  it('returns null for html-rendered types', () => {
    expect(buildOption(spec({ type: 'kpi' }), monthly, lightTheme)).toBeNull();
    expect(buildOption(spec({ type: 'table' }), monthly, lightTheme)).toBeNull();
  });
  it('returns an option for canvas types', () => {
    expect(buildOption(spec({ type: 'bar' }), monthly, lightTheme)).not.toBeNull();
  });
  it('describes the chart for assistive tech', () => {
    expect(describeChart(spec({ type: 'bar' }), { ...monthly, truncated: true })).toBe(
      'Revenue. Bar chart, 3 rows; measures: Revenue, Orders; by Month; results truncated.',
    );
  });
});

describe('kpi and table cells', () => {
  it('formats the first measure of the first row', () => {
    const r: QueryResult = {
      columns: [{ key: 'revenue', label: 'Revenue', role: 'measure', type: 'measure' }],
      rows: [[12345678]],
      rowCount: 1,
      truncated: false,
      cache: 'miss',
      durationMs: 1,
    };
    expect(kpiParts(spec({ type: 'kpi' }), r)).toEqual({ label: 'Revenue', value: '₹1,23,45,678.00' });
    const compact = spec({ type: 'kpi', viz: { ...spec({ type: 'kpi' }).viz, valueFormat: { ...DEFAULT_NUMBER_FORMAT, compact: true } } });
    expect(kpiParts(compact, r)?.value).toBe('₹1.23Cr');
    expect(kpiParts(spec({ type: 'kpi' }), { ...r, rows: [] })).toBeNull();
  });

  it('formats table cells by role and type', () => {
    const month = monthly.columns[0];
    const revenue = monthly.columns[1];
    if (!month || !revenue) throw new Error('fixture');
    const s = spec({ type: 'table' });
    expect(tableCell('2026-01-15T00:00:00Z', month, s, 'month')).toEqual({ text: '2026-01', numeric: false });
    expect(tableCell(100000, revenue, s)).toEqual({ text: '₹1,00,000.00', numeric: true });
    expect(tableCell(null, month, s)).toEqual({ text: '—', numeric: false });
    expect(tableCell(true, { ...month, type: 'boolean' }, s)).toEqual({ text: 'Yes', numeric: false });
  });

  it('trims dates by grain', () => {
    const col = { key: 'd', label: 'D', role: 'dimension' as const, type: 'date' as const };
    expect(formatCategory('2026-05-17', col, 'year')).toBe('2026');
    expect(formatCategory('2026-05-17', col, 'quarter')).toBe('2026-Q2');
    expect(formatCategory('2026-05-17T10:00:00Z', col, 'day')).toBe('2026-05-17');
  });
});

describe('theme resolution', () => {
  it('resolves CSS variables and falls back', () => {
    const read = (n: string): string => (n === '--chart-1' ? ' #112233 ' : '');
    expect(resolveToken('var(--chart-1, #4338ca)', read)).toBe('#112233');
    expect(resolveToken('var(--missing, #abcdef)', read)).toBe('#abcdef');
    expect(resolveToken('#fff', read)).toBe('#fff');
    const t = resolveTheme(defaultTheme, read);
    expect(t.palette[0]).toBe('#112233');
    expect(t.palette).toHaveLength(8);
    // Unset variables fall back to the light @noesis/ui tokens.
    expect(t.text).toBe(lightColors.foreground);
    expect(t.palette[1]).toBe(categorical.light[1]);
    expect(t.tooltip?.background).toBe(lightColors.popover);
    expect(t.axis?.line).toBe(lightColors.input);
    expect(t.splitLine).toEqual({ color: lightColors.border, type: 'dashed' });
    expect(t.sequential).toEqual([...sequential.light]);
  });

  it('defaultTheme reads the @noesis/ui variables', () => {
    expect(defaultTheme.palette.map((p) => p.slice(0, 14))).toEqual(
      Array.from({ length: 8 }, (_, i) => `var(--chart-${i + 1},`),
    );
    expect(defaultTheme.text.startsWith('var(--foreground,')).toBe(true);
    expect(defaultTheme.muted.startsWith('var(--muted-foreground,')).toBe(true);
    expect(defaultTheme.grid.startsWith('var(--border,')).toBe(true);
    expect(defaultTheme.background.startsWith('var(--card,')).toBe(true);
    expect(defaultTheme.fontFamily.startsWith('var(--font-sans,')).toBe(true);
  });

  it('resolves variables to the dark tokens when the page is dark', () => {
    const dark: Record<string, string> = { '--foreground': darkColors.foreground, '--chart-3': categorical.dark[2] };
    const t = resolveTheme(defaultTheme, (n) => dark[n] ?? '');
    expect(t.text).toBe(darkColors.foreground);
    expect(t.palette[2]).toBe(categorical.dark[2]);
  });

  it('light and dark themes are built from tokens', () => {
    expect(lightTheme.palette).toEqual(categorical.light);
    expect(darkTheme.palette).toEqual(categorical.dark);
    expect(darkTheme.background).toBe(darkColors.card);
    expect(lightTheme.radius).toBe(4);
  });

  it('applies tooltip, axis, split-line tokens and caps animation at 240 ms', () => {
    const o = loose(buildBarOption(spec({ type: 'bar' }), monthly, lightTheme)) as unknown as Record<string, unknown> & {
      tooltip: { backgroundColor: string; extraCssText: string };
      yAxis: { splitLine: { lineStyle: { type: string; color: string } } };
      xAxis: { axisLine: { lineStyle: { color: string } } };
      animationDuration: number;
    };
    expect(o.tooltip.backgroundColor).toBe(lightColors.popover);
    expect(o.tooltip.extraCssText).toContain('box-shadow:');
    expect(o.yAxis.splitLine.lineStyle).toEqual({ color: lightColors.border, type: 'dashed' });
    expect(o.xAxis.axisLine.lineStyle.color).toBe(lightColors.input);
    expect(o.animationDuration).toBeLessThanOrEqual(240);
  });
});
