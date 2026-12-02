import { describe, expect, it } from 'vitest';
import type { Dataset } from '@noesis/shared';
import {
  applyLayout,
  buildChartRequest,
  chartsToLayout,
  cleanFilterValues,
  constraintsFor,
  draftFromChart,
  emptyDraft,
  filterIdFor,
  layoutChanges,
  needsCanvas,
  nextPosition,
  previewSpec,
  publishChecklist,
  reconcileForType,
  selectionProblem,
  toPosition,
} from './dashboard-logic';

const DS = '22222222-2222-4222-8222-222222222222';
const DASH = '33333333-3333-4333-8333-333333333333';
const C1 = '44444444-4444-4444-8444-444444444444';

const dataset: Pick<Dataset, 'dimensions' | 'measures'> = {
  dimensions: [
    { name: 'category', label: 'Category', column: 'category', type: 'string' },
    { name: 'order_date', label: 'Order date', column: 'order_date', type: 'date' },
    { name: 'qty', label: 'Qty', column: 'quantity', type: 'number' },
  ],
  measures: [
    { name: 'revenue', label: 'Revenue', agg: 'sum', column: 'amount_inr', format: { style: 'currency', currency: 'INR', notation: 'indian', compact: false, decimals: 2 } },
    { name: 'row_count', label: 'Rows', agg: 'count', column: null, format: { style: 'number', notation: 'indian', compact: false, decimals: 0 } },
  ],
};

describe('layout mapping', () => {
  const charts = [
    { id: 'a', position: { x: 0, y: 0, w: 6, h: 5 } },
    { id: 'b', position: { x: 6, y: 0, w: 6, h: 5 } },
  ];
  it('maps charts to grid items', () => {
    expect(chartsToLayout(charts)[1]).toMatchObject({ i: 'b', x: 6, w: 6 });
  });
  it('returns null when nothing moved', () => {
    expect(layoutChanges(charts, chartsToLayout(charts))).toBeNull();
  });
  it('detects moves and keeps every chart in the request', () => {
    const real = [{ id: C1, position: { x: 0, y: 0, w: 6, h: 5 } }];
    const req = layoutChanges(real, [{ i: C1, x: 3, y: 2, w: 6, h: 4 }]);
    expect(req?.items).toEqual([{ id: C1, position: { x: 3, y: 2, w: 6, h: 4 } }]);
  });
  it('clamps positions into the 12-col grid', () => {
    expect(toPosition({ x: 10, y: -3, w: 6, h: 99 })).toEqual({ x: 6, y: 0, w: 6, h: 24 });
    expect(toPosition({ x: Number.NaN, y: 1.4, w: 0, h: 0 })).toEqual({ x: 0, y: 1, w: 1, h: 1 });
  });
  it('applies layout locally', () => {
    const out = applyLayout(charts, [{ i: 'b', x: 0, y: 5, w: 12, h: 5 }]);
    expect(out[0]?.position).toEqual(charts[0]?.position);
    expect(out[1]?.position).toEqual({ x: 0, y: 5, w: 12, h: 5 });
  });
});

describe('nextPosition', () => {
  it('starts at the origin', () => {
    expect(nextPosition('bar', [])).toEqual({ x: 0, y: 0, w: 6, h: 5 });
  });
  it('sits beside the last row when there is room, else below', () => {
    const one = [{ position: { x: 0, y: 0, w: 6, h: 5 } }];
    expect(nextPosition('bar', one)).toEqual({ x: 6, y: 0, w: 6, h: 5 });
    expect(nextPosition('table', one)).toEqual({ x: 0, y: 5, w: 12, h: 6 });
  });
});

describe('chart request', () => {
  const pos = { x: 0, y: 0, w: 6, h: 5 };
  it('builds a valid bar chart', () => {
    const d = { ...emptyDraft(DS, 'bar'), title: 'Revenue by category', dimensions: [{ field: 'category', grain: '' as const }], measures: ['revenue'] };
    const r = buildChartRequest(d, dataset, pos);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.query.datasetId).toBe(DS);
  });
  it('enforces per-type limits', () => {
    const base = { ...emptyDraft(DS, 'kpi'), title: 'KPI', measures: ['revenue'], dimensions: [{ field: 'category', grain: '' as const }] };
    expect(buildChartRequest(base, dataset, pos).ok).toBe(false);
    expect(constraintsFor('kpi').maxDims).toBe(0);
    expect(buildChartRequest({ ...base, dimensions: [] }, dataset, pos).ok).toBe(true);
  });
  it('rejects grain on a non-date dimension', () => {
    const d = { ...emptyDraft(DS, 'line'), title: 'x', dimensions: [{ field: 'category', grain: 'month' as const }], measures: ['revenue'] };
    const r = buildChartRequest(d, dataset, pos);
    expect(r.ok).toBe(false);
  });
  it('combo needs series for each measure and defaults them', () => {
    const d = { ...emptyDraft(DS, 'combo'), title: 'c', dimensions: [{ field: 'order_date', grain: 'month' as const }], measures: ['revenue', 'row_count'], series: { row_count: { as: 'line' as const, axis: 'right' as const } } };
    const r = buildChartRequest(d, dataset, pos);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.viz.series).toEqual([
      { measure: 'revenue', as: 'bar', axis: 'left' },
      { measure: 'row_count', as: 'line', axis: 'right' },
    ]);
  });
  it('parses filters per dimension type and skips incomplete ones', () => {
    const d = {
      ...emptyDraft(DS, 'table'),
      title: 't',
      measures: ['revenue'],
      filters: [
        { field: 'qty', op: 'gte' as const, value: '5', to: '' },
        { field: 'category', op: 'in' as const, value: 'a, b', to: '' },
        { field: 'order_date', op: 'between' as const, value: '2026-01-01', to: '' },
      ],
    };
    const r = buildChartRequest(d, dataset, pos);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.query.filters).toEqual([
      { field: 'qty', op: 'gte', value: 5 },
      { field: 'category', op: 'in', values: ['a', 'b'] },
    ]);
  });
  it('round-trips a saved chart into a draft', () => {
    const d = { ...emptyDraft(DS, 'line'), title: 'L', dimensions: [{ field: 'order_date', grain: 'day' as const }], measures: ['revenue'], sortField: 'order_date', sortDir: 'asc' as const };
    const req = buildChartRequest(d, dataset, pos);
    if (!req.ok) throw new Error('invalid');
    const back = draftFromChart({ id: C1, dashboardId: DASH, ...req.value });
    expect(back).toMatchObject({ title: 'L', sortField: 'order_date', sortDir: 'asc', dimensions: [{ field: 'order_date', grain: 'day' }] });
    expect(previewSpec(back, dataset, C1, DASH)?.type).toBe('line');
  });
});

describe('dashboard filters', () => {
  it('derives unique ids', () => {
    expect(filterIdFor('Order Date', [])).toBe('order_date');
    expect(filterIdFor('Order Date', ['order_date'])).toBe('order_date_2');
    expect(filterIdFor('123', [])).toBe('filter');
  });
  it('drops empty values', () => {
    const filters = [
      { id: 'cat', label: 'Cat', control: 'select' as const, targets: [{ datasetId: DS, field: 'category' }] },
      { id: 'multi', label: 'M', control: 'multi_select' as const, targets: [{ datasetId: DS, field: 'category' }] },
      { id: 'when', label: 'W', control: 'date_range' as const, targets: [{ datasetId: DS, field: 'order_date' }] },
    ];
    expect(cleanFilterValues(filters, { cat: ' ', multi: 'a, , b', when: { from: '2026-01-01', to: '' } })).toEqual({ multi: ['a', 'b'] });
    expect(cleanFilterValues(filters, { cat: 'x', when: { from: '2026-01-01', to: '2026-02-01' } })).toEqual({
      cat: 'x',
      when: { from: '2026-01-01', to: '2026-02-01' },
    });
  });
});

describe('type reconciliation', () => {
  it('trims selections when the type tightens', () => {
    const d = {
      ...emptyDraft(DS, 'bar'),
      dimensions: [
        { field: 'category', grain: '' as const },
        { field: 'order_date', grain: '' as const },
      ],
      measures: ['revenue', 'row_count'],
      sortField: 'row_count',
    };
    const kpi = reconcileForType(d, 'kpi');
    expect(kpi).toMatchObject({ type: 'kpi', dimensions: [], measures: ['revenue'], sortField: '' });
    expect(selectionProblem(kpi)).toBeNull();
    expect(selectionProblem({ ...d, type: 'pie' })).toMatch(/1 dimension and 1 measure/);
    expect(selectionProblem(emptyDraft(DS, 'table'))).not.toBeNull();
  });
});

describe('publishChecklist', () => {
  it('flags empty dashboards and non-embeddable datasets', () => {
    expect(publishChecklist({ charts: [] }, [])).toEqual(['Add at least one chart.']);
    const ds = { id: DS, name: 'Orders', embeddable: false } as Dataset;
    const chart = { datasetId: DS } as never;
    expect(publishChecklist({ charts: [chart] }, [ds])).toEqual(['Dataset "Orders" is not enabled for embedding.']);
  });
});

describe('needsCanvas', () => {
  it('is false for no charts and for DOM-only chart types', () => {
    expect(needsCanvas([])).toBe(false);
    expect(needsCanvas([{ type: 'kpi' }, { type: 'table' }])).toBe(false);
  });
  it('is true when any chart draws on a canvas', () => {
    expect(needsCanvas([{ type: 'kpi' }, { type: 'bar' }])).toBe(true);
  }); 
});
