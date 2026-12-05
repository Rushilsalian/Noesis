import { describe, expect, it, vi } from 'vitest';
import type { CreateChartRequest, DashboardFilter } from '@noesis/shared';
import { saveGeneratedDashboard, selectDraftCharts } from './ai-dashboard-logic';

const WS = '11111111-1111-4111-8111-111111111111';
const DS = '22222222-2222-4222-8222-222222222222';
const DASH = '33333333-3333-4333-8333-333333333333';

const CHARTS: CreateChartRequest[] = [
  {
    datasetId: DS,
    title: 'Orders KPI',
    type: 'kpi',
    query: { datasetId: DS, dimensions: [], measures: ['orders'], filters: [], sort: [], limit: 50 },
    viz: {
      stacked: false,
      horizontal: false,
      showLegend: false,
      valueFormat: { style: 'number', notation: 'indian', compact: false, decimals: 0 },
    },
    position: { x: 0, y: 0, w: 3, h: 2 },
  },
  {
    datasetId: DS,
    title: 'By region',
    type: 'bar',
    query: { datasetId: DS, dimensions: [{ field: 'region' }], measures: ['orders'], filters: [], sort: [], limit: 50 },
    viz: {
      stacked: false,
      horizontal: false,
      showLegend: true,
      valueFormat: { style: 'number', notation: 'indian', compact: false, decimals: 0 },
    },
    position: { x: 3, y: 0, w: 6, h: 4 },
  },
];

const FILTERS: DashboardFilter[] = [
  { id: 'f_region', label: 'Region', control: 'select', targets: [{ datasetId: DS, field: 'region' }] },
];

describe('ai-dashboard-logic', () => {
  it('filters out excluded charts and saves dashboard + kept charts + filters cleanly', async () => {
    const kept = selectDraftCharts(CHARTS, new Set([0]));
    expect(kept).toHaveLength(1);
    expect(kept[0]?.title).toBe('By region');

    const create = vi.fn().mockResolvedValue({ ok: true, status: 201, data: { id: DASH } });
    const addChart = vi.fn().mockResolvedValue({ ok: true, status: 201, data: 2 });
    const update = vi.fn().mockResolvedValue({ ok: true, status: 200, data: undefined });

    const out = await saveGeneratedDashboard(
      { create, addChart, update },
      { workspaceId: WS, name: 'Regional Sales', charts: kept, filters: FILTERS },
    );
    expect(out).toEqual({ ok: true, dashboardId: DASH });
    expect(addChart).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(DASH, { filters: FILTERS, version: 2 });
  });

  it('propagates plan_limit_exceeded without adding charts', async () => {
    const create = vi.fn().mockResolvedValue({
      ok: false,
      error: { status: 403, code: 'plan_limit_exceeded', message: 'Limit reached' },
    });
    const addChart = vi.fn();
    const update = vi.fn();

    const out = await saveGeneratedDashboard(
      { create, addChart, update },
      { workspaceId: WS, name: 'Over cap', charts: CHARTS, filters: [] },
    );
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.error.code).toBe('plan_limit_exceeded');
    expect(addChart).not.toHaveBeenCalled();
  });
});

