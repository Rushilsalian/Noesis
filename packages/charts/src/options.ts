import type { ComposeOption } from 'echarts/core';
import type { BarSeriesOption, LineSeriesOption, PieSeriesOption } from 'echarts/charts';
import type {
  AriaComponentOption,
  GridComponentOption,
  LegendComponentOption,
  TooltipComponentOption,
} from 'echarts/components';
import type { ChartSpec, NumberFormat, QueryResult } from '@noesis/shared';
import { escapeHtml, toCartesianData, toSlices, type CartesianData, type Grain } from './data';
import { formatAxisValue, formatNumber } from './format';
import type { ChartTheme } from './theme';

export type NoesisOption = ComposeOption<
  | BarSeriesOption
  | LineSeriesOption
  | PieSeriesOption
  | AriaComponentOption
  | GridComponentOption
  | LegendComponentOption
  | TooltipComponentOption
>;

/** The subset of ChartSpec the builders read; lets tests and the console pass drafts. */
export type ChartSpecInput = Pick<ChartSpec, 'type' | 'viz' | 'query'> & Partial<Pick<ChartSpec, 'title'>>;

export interface TooltipItem {
  marker?: unknown;
  seriesName?: string;
  name?: string;
  value?: unknown;
  percent?: number;
  axisValueLabel?: string;
}

function grainsOf(spec: ChartSpecInput): (Grain | undefined)[] {
  return spec.query.dimensions.map((d) => d.grain);
}

function valueText(value: unknown, fmt: NumberFormat): string {
  if (typeof value === 'number' || typeof value === 'string') return formatNumber(value, fmt);
  return formatNumber(null, fmt);
}

/** Tooltip HTML. Every label is escaped: dimension values are tenant-controlled text. */
export function tooltipHtml(items: TooltipItem | readonly TooltipItem[], fmt: NumberFormat): string {
  const list = Array.isArray(items) ? (items as readonly TooltipItem[]) : [items as TooltipItem];
  const first = list[0];
  if (!first) return '';
  const header = first.axisValueLabel ?? first.name ?? '';
  const lines = list.map((it) => {
    const marker = typeof it.marker === 'string' ? it.marker : '';
    const pct = typeof it.percent === 'number' ? ` (${it.percent.toFixed(1)}%)` : '';
    return `${marker}${escapeHtml(it.seriesName ?? it.name ?? '')}: <b>${escapeHtml(valueText(it.value, fmt))}</b>${pct}`;
  });
  const head = header !== '' && list.length > 1 ? `<div>${escapeHtml(header)}</div>` : '';
  return `${head}${lines.join('<br/>')}`;
}

function tooltipBase(
  theme: ChartTheme,
): Pick<TooltipComponentOption, 'backgroundColor' | 'borderColor' | 'borderWidth' | 'padding' | 'textStyle' | 'confine' | 'extraCssText'> {
  const t = theme.tooltip;
  return {
    backgroundColor: t?.background ?? theme.background,
    borderColor: t?.border ?? theme.grid,
    borderWidth: 1,
    padding: [6, 10],
    textStyle: { color: t?.text ?? theme.text, fontFamily: theme.fontFamily, fontSize: 12 },
    confine: true,
    // HTML tooltip: token shadow and radius; figures use tabular numerals.
    extraCssText: [
      t ? `box-shadow:${t.shadow}` : '',
      `border-radius:${t?.radius ?? theme.radius}px`,
      'font-variant-numeric:tabular-nums',
    ]
      .filter(Boolean)
      .join(';'),
  };
}

function legendFor(names: string[], show: boolean, theme: ChartTheme): Pick<NoesisOption, 'legend'> {
  if (!show || names.length < 2) return {};
  return {
    legend: {
      type: 'scroll',
      bottom: 0,
      data: names,
      textStyle: { color: theme.muted, fontFamily: theme.fontFamily },
    },
  };
}

function common(
  theme: ChartTheme,
): Pick<NoesisOption, 'color' | 'backgroundColor' | 'textStyle' | 'aria' | 'animationDuration' | 'animationDurationUpdate' | 'animationEasing'> {
  return {
    color: [...theme.palette],
    backgroundColor: 'transparent',
    textStyle: { fontFamily: theme.fontFamily, color: theme.text },
    aria: { enabled: true },
    // Calm motion: at most 240 ms (ChartCanvas turns animation off under reduced motion).
    animationDuration: Math.min(theme.animationDuration ?? 240, 240),
    animationDurationUpdate: Math.min(theme.animationDuration ?? 240, 240),
    animationEasing: 'cubicOut',
  };
}

function categoryAxis(data: string[], theme: ChartTheme, horizontal: boolean) {
  return {
    type: 'category' as const,
    data,
    inverse: horizontal,
    axisLabel: { color: theme.axis?.label ?? theme.muted, fontSize: theme.axis?.fontSize ?? 12, hideOverlap: true },
    axisLine: { lineStyle: { color: theme.axis?.line ?? theme.grid } },
    axisTick: { alignWithLabel: true, lineStyle: { color: theme.axis?.line ?? theme.grid } },
  };
}

function valueAxis(fmt: NumberFormat, theme: ChartTheme, showSplit: boolean) {
  return {
    type: 'value' as const,
    axisLabel: {
      color: theme.axis?.label ?? theme.muted,
      fontSize: theme.axis?.fontSize ?? 12,
      formatter: (v: number): string => formatAxisValue(v, fmt),
    },
    splitLine: {
      show: showSplit,
      lineStyle: { color: theme.splitLine?.color ?? theme.grid, type: theme.splitLine?.type ?? 'solid' },
    },
  };
}

function gridFor(hasLegend: boolean) {
  return { left: 8, right: 16, top: 16, bottom: hasLegend ? 36 : 8, containLabel: true };
}

function cartesianFrame(
  data: CartesianData,
  spec: ChartSpecInput,
  theme: ChartTheme,
  kind: 'bar' | 'line',
): Pick<NoesisOption, 'xAxis' | 'yAxis' | 'grid' | 'legend' | 'tooltip'> {
  const horizontal = spec.viz.horizontal && kind === 'bar';
  const fmt = spec.viz.valueFormat;
  const names = data.series.map((s) => s.name);
  const hasLegend = spec.viz.showLegend && names.length > 1;
  const cat = categoryAxis(data.categories, theme, horizontal);
  const val = valueAxis(fmt, theme, true);
  return {
    xAxis: horizontal ? val : cat,
    yAxis: horizontal ? cat : val,
    grid: gridFor(hasLegend),
    ...legendFor(names, spec.viz.showLegend, theme),
    tooltip: {
      ...tooltipBase(theme),
      trigger: 'axis',
      axisPointer: { type: kind === 'bar' ? 'shadow' : 'line' },
      formatter: (params) => tooltipHtml(params as TooltipItem | TooltipItem[], fmt),
    },
  };
}

export function buildBarOption(spec: ChartSpecInput, result: QueryResult, theme: ChartTheme): NoesisOption {
  const data = toCartesianData(result, grainsOf(spec));
  return {
    ...common(theme),
    ...cartesianFrame(data, spec, theme, 'bar'),
    series: data.series.map(
      (s): BarSeriesOption => ({
        type: 'bar',
        name: s.name,
        data: s.values,
        ...(spec.viz.stacked ? { stack: 'total' } : {}),
        barMaxWidth: 48,
      }),
    ),
  };
}

function lineSeries(data: CartesianData, spec: ChartSpecInput, area: boolean): LineSeriesOption[] {
  return data.series.map(
    (s): LineSeriesOption => ({
      type: 'line',
      name: s.name,
      data: s.values,
      showSymbol: data.categories.length <= 40,
      ...(spec.viz.stacked ? { stack: 'total' } : {}),
      ...(area ? { areaStyle: { opacity: spec.viz.stacked ? 0.7 : 0.25 } } : {}),
    }),
  );
}

export function buildLineOption(spec: ChartSpecInput, result: QueryResult, theme: ChartTheme): NoesisOption {
  const data = toCartesianData(result, grainsOf(spec));
  return { ...common(theme), ...cartesianFrame(data, spec, theme, 'line'), series: lineSeries(data, spec, false) };
}

export function buildAreaOption(spec: ChartSpecInput, result: QueryResult, theme: ChartTheme): NoesisOption {
  const data = toCartesianData(result, grainsOf(spec));
  return { ...common(theme), ...cartesianFrame(data, spec, theme, 'line'), series: lineSeries(data, spec, true) };
}

export function buildPieOption(spec: ChartSpecInput, result: QueryResult, theme: ChartTheme): NoesisOption {
  const donut = spec.type === 'donut';
  const slices = toSlices(result, spec.query.dimensions[0]?.grain);
  const fmt = spec.viz.valueFormat;
  const hasLegend = spec.viz.showLegend && slices.length > 1;
  return {
    ...common(theme),
    ...legendFor(
      slices.map((s) => s.name),
      spec.viz.showLegend,
      theme,
    ),
    tooltip: {
      ...tooltipBase(theme),
      trigger: 'item',
      formatter: (params) => tooltipHtml(params as TooltipItem, fmt),
    },
    series: [
      {
        type: 'pie',
        radius: donut ? ['48%', '72%'] : ['0%', '72%'],
        center: ['50%', hasLegend ? '45%' : '50%'],
        avoidLabelOverlap: true,
        itemStyle: { borderColor: theme.background, borderWidth: 2, borderRadius: donut ? 4 : 0 },
        label: { show: false },
        emphasis: { label: { show: false } },
        data: slices.map((s) => ({ name: s.name, value: s.value })),
      },
    ],
  };
}

/**
 * Bars and lines on up to two value axes, driven by `viz.series`. Measures missing from
 * `viz.series` fall back to left-axis bars so a half-configured combo still renders.
 */
export function buildComboOption(spec: ChartSpecInput, result: QueryResult, theme: ChartTheme): NoesisOption {
  const data = toCartesianData(result, grainsOf(spec));
  const fmt = spec.viz.valueFormat;
  const configured = new Map((spec.viz.series ?? []).map((s) => [s.measure, s]));
  const hasRight = (spec.viz.series ?? []).some((s) => s.axis === 'right');
  const names = data.series.map((s) => s.name);
  const hasLegend = spec.viz.showLegend && names.length > 1;

  const series = data.series.map((s): BarSeriesOption | LineSeriesOption => {
    const cfg = configured.get(s.measureKey);
    const as = cfg?.as ?? 'bar';
    const yAxisIndex = cfg?.axis === 'right' ? 1 : 0;
    return as === 'line'
      ? { type: 'line', name: s.name, data: s.values, yAxisIndex, showSymbol: data.categories.length <= 40 }
      : { type: 'bar', name: s.name, data: s.values, yAxisIndex, barMaxWidth: 48 };
  });

  return {
    ...common(theme),
    xAxis: categoryAxis(data.categories, theme, false),
    yAxis: hasRight ? [valueAxis(fmt, theme, true), valueAxis(fmt, theme, false)] : valueAxis(fmt, theme, true),
    grid: gridFor(hasLegend),
    ...legendFor(names, spec.viz.showLegend, theme),
    tooltip: {
      ...tooltipBase(theme),
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => tooltipHtml(params as TooltipItem | TooltipItem[], fmt),
    },
    series,
  };
}

/** Option for the ECharts-rendered types. KPI and table are HTML and have no option. */
export function buildOption(spec: ChartSpecInput, result: QueryResult, theme: ChartTheme): NoesisOption | null {
  switch (spec.type) {
    case 'bar':
      return buildBarOption(spec, result, theme);
    case 'line':
      return buildLineOption(spec, result, theme);
    case 'area':
      return buildAreaOption(spec, result, theme);
    case 'pie':
    case 'donut':
      return buildPieOption(spec, result, theme);
    case 'combo':
      return buildComboOption(spec, result, theme);
    case 'kpi':
    case 'table':
      return null;
  }
}

/** Plain-language summary used for aria-label and the screen-reader description. */
export function describeChart(spec: ChartSpecInput, result: QueryResult): string {
  const title = spec.title ? `${spec.title}. ` : '';
  const kind = spec.type === 'donut' ? 'Donut chart' : spec.type === 'kpi' ? 'KPI' : `${capitalise(spec.type)} chart`;
  const dims = result.columns.filter((c) => c.role === 'dimension');
  const measures = result.columns.filter((c) => c.role === 'measure');
  const parts = [`${kind}, ${result.rows.length} ${result.rows.length === 1 ? 'row' : 'rows'}`];
  if (measures.length > 0) parts.push(`measures: ${measures.map((m) => m.label).join(', ')}`);
  if (dims.length > 0) parts.push(`by ${dims.map((d) => d.label).join(', ')}`);
  if (result.truncated) parts.push('results truncated');
  return `${title}${parts.join('; ')}.`;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
