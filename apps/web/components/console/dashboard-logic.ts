import {
  CreateChartRequest,
  DEFAULT_NUMBER_FORMAT,
  FIELD_NAME_REGEX,
  UpdateLayoutRequest,
  type ChartPosition,
  type ChartSpec,
  type ChartType,
  type ComboSeries,
  type Dashboard,
  type DashboardFilter,
  type DashboardFilterValues,
  type Dataset,
  type Filter,
  type Grain,
  type NumberFormat,
  validateQuerySpecAgainstDataset,
} from '@noesis/shared';

export const GRID_COLS = 12;
export const ROW_HEIGHT = 60;
export const GRID_MARGIN = 12;

export const CHART_TYPES: { type: ChartType; label: string }[] = [
  { type: 'bar', label: 'Bar' },
  { type: 'line', label: 'Line' },
  { type: 'area', label: 'Area' },
  { type: 'pie', label: 'Pie' },
  { type: 'donut', label: 'Donut' },
  { type: 'kpi', label: 'KPI' },
  { type: 'table', label: 'Table' },
  { type: 'combo', label: 'Combo' },
];

export interface TypeConstraints {
  minDims: number;
  maxDims: number;
  minMeasures: number;
  maxMeasures: number;
  hint: string;
}

/** Mirrors the per-type limits in the shared ChartSpec refinement (plus QuerySpec maxima). */
export function constraintsFor(type: ChartType): TypeConstraints {
  switch (type) {
    case 'pie':
    case 'donut':
      return { minDims: 1, maxDims: 1, minMeasures: 1, maxMeasures: 1, hint: '1 dimension and 1 measure' };
    case 'kpi':
      return { minDims: 0, maxDims: 0, minMeasures: 1, maxMeasures: 1, hint: '1 measure, no dimensions' };
    case 'combo':
      return { minDims: 1, maxDims: 1, minMeasures: 2, maxMeasures: 6, hint: '1 dimension and 2 or more measures' };
    case 'table':
      return { minDims: 0, maxDims: 3, minMeasures: 0, maxMeasures: 6, hint: 'Up to 3 dimensions and 6 measures' };
    default:
      return { minDims: 1, maxDims: 2, minMeasures: 1, maxMeasures: 6, hint: '1-2 dimensions and at least 1 measure' };
  }
}

export function defaultSize(type: ChartType): { w: number; h: number } {
  switch (type) {
    case 'kpi':
      return { w: 3, h: 3 };
    case 'table':
      return { w: 12, h: 6 };
    case 'pie':
    case 'donut':
      return { w: 4, h: 5 };
    default:
      return { w: 6, h: 5 };
  }
}

/** Places a new chart below everything else, at column 0, or beside the last row if it fits. */
export function nextPosition(type: ChartType, existing: readonly { position: ChartPosition }[]): ChartPosition {
  const { w, h } = defaultSize(type);
  const bottom = existing.reduce((m, c) => Math.max(m, c.position.y + c.position.h), 0);
  const lastRow = existing.filter((c) => c.position.y + c.position.h === bottom);
  const usedRight = lastRow.reduce((m, c) => Math.max(m, c.position.x + c.position.w), 0);
  if (lastRow.length > 0 && usedRight + w <= GRID_COLS) {
    const y = lastRow.reduce((m, c) => Math.min(m, c.position.y), Number.POSITIVE_INFINITY);
    return { x: usedRight, y, w, h };
  }
  return { x: 0, y: bottom, w, h };
}

/** The grid item shape (react-grid-layout LayoutItem subset). */
export interface GridItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW: number;
  minH: number;
}

export function chartsToLayout(charts: readonly Pick<ChartSpec, 'id' | 'position'>[]): GridItem[] {
  return charts.map((c) => ({ i: c.id, ...c.position, minW: 1, minH: 2 }));
}

function clampInt(n: number, min: number, max: number): number {
  const v = Number.isFinite(n) ? Math.round(n) : min;
  return Math.min(max, Math.max(min, v));
}

/** Clamps grid output into ChartPosition limits. */
export function toPosition(item: Pick<GridItem, 'x' | 'y' | 'w' | 'h'>): ChartPosition {
  const w = clampInt(item.w, 1, GRID_COLS);
  const x = clampInt(item.x, 0, GRID_COLS - w);
  return { x, y: clampInt(item.y, 0, Number.MAX_SAFE_INTEGER), w, h: clampInt(item.h, 1, 24) };
}

export function positionsEqual(a: ChartPosition, b: ChartPosition): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

/** Returns the layout request for items that moved, or null when nothing changed. */
export function layoutChanges(
  charts: readonly Pick<ChartSpec, 'id' | 'position'>[],
  layout: readonly Pick<GridItem, 'i' | 'x' | 'y' | 'w' | 'h'>[],
): UpdateLayoutRequest | null {
  const byId = new Map(layout.map((l) => [l.i, l]));
  let changed = false;
  const items = charts.map((c) => {
    const l = byId.get(c.id);
    const position = l ? toPosition(l) : c.position;
    if (!positionsEqual(position, c.position)) changed = true;
    return { id: c.id, position };
  });
  // The route replaces the whole layout, so send every chart (not only the moved ones).
  return changed ? UpdateLayoutRequest.parse({ items }) : null;
}

/** Applies a layout to local chart state without a round trip. */
export function applyLayout<T extends Pick<ChartSpec, 'id' | 'position'>>(
  charts: readonly T[],
  layout: readonly Pick<GridItem, 'i' | 'x' | 'y' | 'w' | 'h'>[],
): T[] {
  const byId = new Map(layout.map((l) => [l.i, l]));
  return charts.map((c) => {
    const l = byId.get(c.id);
    return l ? { ...c, position: toPosition(l) } : c;
  });
}

/** Pixel height available to the chart inside a card of `h` grid rows. */
export function chartHeightPx(h: number, chrome = 56): number {
  return Math.max(120, h * ROW_HEIGHT + (h - 1) * GRID_MARGIN - chrome);
}

// ---------------------------------------------------------------- chart draft

export interface FilterDraft {
  field: string;
  op: Filter['op'];
  /** Raw text; parsed per operator and dimension type. */
  value: string;
  to: string;
}

export interface ChartDraft {
  title: string;
  type: ChartType;
  datasetId: string;
  dimensions: { field: string; grain: Grain | '' }[];
  measures: string[];
  filters: FilterDraft[];
  sortField: string;
  sortDir: 'asc' | 'desc';
  limit: number;
  stacked: boolean;
  horizontal: boolean;
  showLegend: boolean;
  valueFormat: NumberFormat;
  series: Record<string, Pick<ComboSeries, 'as' | 'axis'>>;
}

export function emptyDraft(datasetId: string, type: ChartType = 'bar'): ChartDraft {
  return {
    title: '',
    type,
    datasetId,
    dimensions: [],
    measures: [],
    filters: [],
    sortField: '',
    sortDir: 'desc',
    limit: 500,
    stacked: false,
    horizontal: false,
    showLegend: true,
    valueFormat: DEFAULT_NUMBER_FORMAT,
    series: {},
  };
}

export function draftFromChart(c: ChartSpec): ChartDraft {
  const series: ChartDraft['series'] = {};
  for (const s of c.viz.series ?? []) series[s.measure] = { as: s.as, axis: s.axis };
  const sort = c.query.sort[0];
  return {
    title: c.title,
    type: c.type,
    datasetId: c.datasetId,
    dimensions: c.query.dimensions.map((d) => ({ field: d.field, grain: d.grain ?? '' })),
    measures: [...c.query.measures],
    filters: c.query.filters.map(filterToDraft),
    sortField: sort?.field ?? '',
    sortDir: sort?.dir ?? 'desc',
    limit: c.query.limit,
    stacked: c.viz.stacked,
    horizontal: c.viz.horizontal,
    showLegend: c.viz.showLegend,
    valueFormat: c.viz.valueFormat,
    series,
  };
}

function filterToDraft(f: Filter): FilterDraft {
  switch (f.op) {
    case 'in':
    case 'not_in':
      return { field: f.field, op: f.op, value: f.values.join(', '), to: '' };
    case 'between':
      return { field: f.field, op: f.op, value: String(f.from), to: String(f.to) };
    case 'is_null':
    case 'not_null':
      return { field: f.field, op: f.op, value: '', to: '' };
    default:
      return { field: f.field, op: f.op, value: String(f.value), to: '' };
  }
}

export const FILTER_OPS: { op: Filter['op']; label: string }[] = [
  { op: 'eq', label: 'equals' },
  { op: 'neq', label: 'does not equal' },
  { op: 'in', label: 'is one of' },
  { op: 'not_in', label: 'is not one of' },
  { op: 'contains', label: 'contains' },
  { op: 'gt', label: '>' },
  { op: 'gte', label: '>=' },
  { op: 'lt', label: '<' },
  { op: 'lte', label: '<=' },
  { op: 'between', label: 'between' },
  { op: 'is_null', label: 'is empty' },
  { op: 'not_null', label: 'is not empty' },
];

export function opsForType(type: Dataset['dimensions'][number]['type']): Filter['op'][] {
  const common: Filter['op'][] = ['eq', 'neq', 'in', 'not_in', 'is_null', 'not_null'];
  if (type === 'string') return [...common, 'contains'];
  if (type === 'number' || type === 'date' || type === 'datetime') {
    return [...common, 'gt', 'gte', 'lt', 'lte', 'between'];
  }
  return common;
}

type DimType = Dataset['dimensions'][number]['type'];

function scalar(raw: string, type: DimType): string | number | boolean {
  const t = raw.trim();
  if (type === 'number' && t !== '' && Number.isFinite(Number(t))) return Number(t);
  if (type === 'boolean') return t.toLowerCase() === 'true';
  return t;
}

function bound(raw: string, type: DimType): string | number {
  const t = raw.trim();
  return type === 'number' && t !== '' && Number.isFinite(Number(t)) ? Number(t) : t;
}

export function draftFilterToFilter(f: FilterDraft, type: DimType): Filter | null {
  if (f.field === '') return null;
  switch (f.op) {
    case 'is_null':
    case 'not_null':
      return { field: f.field, op: f.op };
    case 'in':
    case 'not_in': {
      const values = f.value
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s !== '')
        .map((s) => scalar(s, type));
      return values.length ? { field: f.field, op: f.op, values } : null;
    }
    case 'between':
      return f.value.trim() && f.to.trim()
        ? { field: f.field, op: 'between', from: bound(f.value, type), to: bound(f.to, type) }
        : null;
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte':
      return f.value.trim() ? { field: f.field, op: f.op, value: bound(f.value, type) } : null;
    case 'contains':
      return f.value !== '' ? { field: f.field, op: 'contains', value: f.value } : null;
    default:
      return f.value.trim() !== '' || type === 'string'
        ? { field: f.field, op: f.op, value: scalar(f.value, type) }
        : null;
  }
}

export interface ChartIssue {
  path: string;
  message: string;
}

/** Builds the chart request body and validates it (shared schema + dataset field check). */
export function buildChartRequest(
  draft: ChartDraft,
  dataset: Pick<Dataset, 'dimensions' | 'measures'>,
  position: ChartPosition,
): { ok: true; value: CreateChartRequest } | { ok: false; issues: ChartIssue[] } {
  const dimType = new Map(dataset.dimensions.map((d) => [d.name, d.type]));
  const filters: Filter[] = [];
  for (const f of draft.filters) {
    const t = dimType.get(f.field);
    if (!t) continue;
    const built = draftFilterToFilter(f, t);
    if (built) filters.push(built);
  }
  const sortable = new Set([...draft.dimensions.map((d) => d.field), ...draft.measures]);
  const sort = draft.sortField && sortable.has(draft.sortField) ? [{ field: draft.sortField, dir: draft.sortDir }] : [];
  const series =
    draft.type === 'combo'
      ? draft.measures.map((m) => ({ measure: m, as: draft.series[m]?.as ?? 'bar', axis: draft.series[m]?.axis ?? 'left' }))
      : undefined;
  const raw = {
    datasetId: draft.datasetId,
    title: draft.title,
    type: draft.type,
    query: {
      datasetId: draft.datasetId,
      dimensions: draft.dimensions.map((d) => ({ field: d.field, ...(d.grain ? { grain: d.grain } : {}) })),
      measures: draft.measures,
      filters,
      sort,
      limit: draft.limit,
    },
    viz: {
      stacked: draft.stacked,
      horizontal: draft.horizontal,
      showLegend: draft.showLegend,
      valueFormat: draft.valueFormat,
      ...(series ? { series } : {}),
    },
    position,
  };
  const parsed = CreateChartRequest.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    };
  }
  const fieldIssues = validateQuerySpecAgainstDataset(parsed.data.query, dataset);
  if (fieldIssues.length) {
    return { ok: false, issues: fieldIssues.map((i) => ({ path: i.path, message: i.message })) };
  }
  return { ok: true, value: parsed.data };
}

/** Preview needs a runnable query even before the title is filled in. */
export function previewSpec(draft: ChartDraft, dataset: Pick<Dataset, 'dimensions' | 'measures'>, id: string, dashboardId: string): ChartSpec | null {
  const r = buildChartRequest({ ...draft, title: draft.title.trim() || 'Preview' }, dataset, { x: 0, y: 0, w: 6, h: 5 });
  return r.ok ? { id, dashboardId, ...r.value } : null;
}

// ------------------------------------------------------------ dashboard filters

export function filterIdFor(label: string, taken: readonly string[]): string {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .replace(/^[^a-z]+/, '')
      .slice(0, 40) || 'filter';
  let id = FIELD_NAME_REGEX.test(base) ? base : 'filter';
  let n = 2;
  while (taken.includes(id)) id = `${base}_${n++}`;
  return id;
}

/** Drops empty values so the request carries only active filters. */
export function cleanFilterValues(
  filters: readonly DashboardFilter[],
  raw: Record<string, string | string[] | { from: string; to: string }>,
): DashboardFilterValues {
  const out: DashboardFilterValues = {};
  for (const f of filters) {
    const v = raw[f.id];
    if (v === undefined) continue;
    if (typeof v === 'string') {
      if (f.control === 'multi_select') {
        const vals = v.split(',').map((x) => x.trim()).filter(Boolean);
        if (vals.length) out[f.id] = vals;
      } else if (v.trim() !== '') out[f.id] = v.trim();
    } else if (Array.isArray(v)) {
      const vals = v.map((s) => s.trim()).filter(Boolean);
      if (vals.length) out[f.id] = vals;
    } else if (v.from && v.to) {
      out[f.id] = { from: v.from, to: v.to };
    }
  }
  return out;
}

/** Datasets used by the dashboard's charts, for filter target pickers. */
export function dashboardDatasets(d: Pick<Dashboard, 'charts'>, all: readonly Dataset[]): Dataset[] {
  const ids = new Set(d.charts.map((c) => c.datasetId));
  return all.filter((x) => ids.has(x.id));
}

/** True when any chart draws on an ECharts canvas (KPI tiles and tables are plain DOM). */
export function needsCanvas(charts: readonly Pick<ChartSpec, 'type'>[]): boolean {
  return charts.some((c) => c.type !== 'kpi' && c.type !== 'table');
}

/** Short reasons shown when a dashboard cannot be published yet. */
export function publishChecklist(d: Pick<Dashboard, 'charts'>, datasets: readonly Dataset[]): string[] {
  const reasons: string[] = [];
  if (d.charts.length === 0) reasons.push('Add at least one chart.');
  const byId = new Map(datasets.map((x) => [x.id, x]));
  const bad = new Set<string>();
  for (const c of d.charts) {
    const ds = byId.get(c.datasetId);
    if (ds && !ds.embeddable) bad.add(ds.name);
  }
  for (const name of bad) reasons.push(`Dataset "${name}" is not enabled for embedding.`);
  return reasons;
}

/** Trims a draft's selections to the limits of `type` (used when the chart type changes). */
export function reconcileForType(draft: ChartDraft, type: ChartType): ChartDraft {
  const c = constraintsFor(type);
  const dimensions = draft.dimensions.slice(0, c.maxDims);
  const measures = draft.measures.slice(0, c.maxMeasures);
  const sortable = new Set([...dimensions.map((d) => d.field), ...measures]);
  return {
    ...draft,
    type,
    dimensions,
    measures,
    sortField: sortable.has(draft.sortField) ? draft.sortField : '',
  };
}

/** Whether the selection counts satisfy the type's limits; null when fine. */
export function selectionProblem(draft: ChartDraft): string | null {
  const c = constraintsFor(draft.type);
  const nd = draft.dimensions.length;
  const nm = draft.measures.length;
  if (nd < c.minDims || nd > c.maxDims || nm < c.minMeasures || nm > c.maxMeasures) {
    return `This chart type needs ${c.hint}.`;
  }
  if (nd + nm === 0) return 'Pick at least one dimension or measure.';
  return null;
}

export function numberFormatFromChoice(
  style: NumberFormat['style'],
  notation: NumberFormat['notation'],
  compact: boolean,
): NumberFormat {
  return style === 'currency'
    ? { style, currency: 'INR', notation, compact, decimals: 2 }
    : { style, notation, compact, decimals: style === 'percent' ? 1 : 2 };
}

// ---------------------------------------------------------------- versions and cache mode

/** Reads the new dashboard `version` from a write response, tolerating servers that omit it. */
export function extractVersion(body: unknown): number | undefined {
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    const v = (body as Record<string, unknown>).version;
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0) return v;
  }
  return undefined;
}

/** Returns the same object when the version is absent or unchanged. */
export function withVersion<D extends { dashboard: { version: number } }>(data: D, version: number | undefined): D {
  if (version === undefined || version === data.dashboard.version) return data;
  return { ...data, dashboard: { ...data.dashboard, version } };
}

export interface CacheTrigger {
  nonce: number;
  retry: number;
}

/**
 * Cache bypass applies only to the fetch caused by a new Refresh or Retry. `consumed` is the
 * trigger the previous fetch already honoured; later fetches (filter or tenant changes) use the cache.
 */
export function cacheModeFor(
  trigger: CacheTrigger,
  consumed: CacheTrigger,
): { mode: 'bypass' | 'default'; consumed: CacheTrigger } {
  const fresh = trigger.nonce !== consumed.nonce || trigger.retry !== consumed.retry;
  return { mode: fresh ? 'bypass' : 'default', consumed: { nonce: trigger.nonce, retry: trigger.retry } };
}
