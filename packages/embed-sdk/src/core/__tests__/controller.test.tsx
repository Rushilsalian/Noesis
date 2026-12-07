import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { EmbedDashboard, QueryResult } from '@noesis/shared';
import { DashboardController } from '../controller';
import { DashboardView } from '../DashboardView';
import { TokenManager } from '../token-manager';
import type { EmbedHandlers } from '../types';
import {
  CHART_A,
  CHART_B,
  DASH_ID,
  FAR_FUTURE,
  dashboard,
  errorResponse,
  json,
  makeToken,
  mockFetch,
  result,
  type Call,
} from './helpers';

const theme = {
  palette: ['#1', '#2', '#3', '#4', '#5', '#6', '#7', '#8'] as const,
  fontFamily: 'sans-serif',
  text: '#000',
  muted: '#666',
  grid: '#ccc',
  background: '#fff',
  radius: 8,
};

function make(handler: (c: Call) => Response | Promise<Response>, handlers: EmbedHandlers = {}, initialFilters?: Record<string, string>) {
  const m = mockFetch(handler);
  const tokens = new TokenManager({ token: makeToken({ exp: FAR_FUTURE }) });
  const controller = new DashboardController({
    baseUrl: 'https://noesis.example',
    dashboardId: DASH_ID,
    tokens,
    handlers: () => handlers,
    fetch: m.fetch,
    initialFilters,
  });
  return { ...m, controller, tokens };
}

async function settled(c: DashboardController, until: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !until(); i += 1) await new Promise((r) => setTimeout(r, 1));
  if (!until()) throw new Error('timed out');
  void c;
}

const routes =
  (dash: EmbedDashboard = dashboard(), onChart?: (c: Call) => Response | undefined) =>
  (c: Call): Response => {
    if (c.method === 'GET') return json(200, dash);
    const body = c.body as { kind: string; chartId?: string };
    if (body.kind === 'filter_options') return json(200, result([['West'], ['East']]));
    return onChart?.(c) ?? json(200, result([[body.chartId === CHART_A ? 100 : 200]]));
  };

describe('DashboardController events', () => {
  it('emits onLoad once after every chart settles, with count and duration', async () => {
    let t = 1000;
    const onLoad = vi.fn();
    const m = mockFetch(routes());
    const tokens = new TokenManager({ token: makeToken({ exp: FAR_FUTURE }) });
    const c = new DashboardController({
      baseUrl: 'https://x.example',
      dashboardId: DASH_ID,
      tokens,
      handlers: () => ({ onLoad }),
      fetch: m.fetch,
      now: () => (t += 10),
    });
    c.load();
    await settled(c, () => onLoad.mock.calls.length > 0);
    await new Promise((r) => setTimeout(r, 10));
    expect(onLoad).toHaveBeenCalledTimes(1);
    const info = onLoad.mock.calls[0]?.[0] as { dashboardId: string; chartCount: number; durationMs: number };
    expect(info.dashboardId).toBe(DASH_ID);
    expect(info.chartCount).toBe(2);
    expect(info.durationMs).toBeGreaterThan(0);
    expect(c.getSnapshot().status).toBe('ready');
    c.dispose();
  });

  it('uses prefetched results and skips their queries', async () => {
    const onLoad = vi.fn();
    const dash = dashboard({ prefetched: { [CHART_A]: result([[7]]), [CHART_B]: result([[8]]) } });
    const s = make(routes(dash), { onLoad });
    s.controller.load();
    await settled(s.controller, () => onLoad.mock.calls.length > 0);
    const chartCalls = s.calls.filter((c) => c.method === 'POST' && (c.body as { kind: string }).kind === 'chart');
    expect(chartCalls).toHaveLength(0);
    expect(s.controller.getSnapshot().charts[CHART_A]?.result?.rows).toEqual([[7]]);
    s.controller.dispose();
  });

  it('ignores prefetched results when initial filters are set', async () => {
    const onLoad = vi.fn();
    const dash = dashboard({ prefetched: { [CHART_A]: result([[7]]), [CHART_B]: result([[8]]) } });
    const s = make(routes(dash), { onLoad }, { region: 'West' });
    s.controller.load();
    await settled(s.controller, () => onLoad.mock.calls.length > 0);
    const chartCalls = s.calls.filter((c) => c.method === 'POST' && (c.body as { kind: string }).kind === 'chart');
    expect(chartCalls).toHaveLength(2);
    expect(chartCalls.every((c) => JSON.stringify((c.body as { filterValues: unknown }).filterValues) === '{"region":"West"}')).toBe(true);
    s.controller.dispose();
  });

  it('emits onError with chartId for a failing chart and still reports load', async () => {
    const onError = vi.fn();
    const onLoad = vi.fn();
    const s = make(
      routes(dashboard(), (c) => ((c.body as { chartId?: string }).chartId === CHART_B ? errorResponse(500, 'query_failed', 'req_9') : undefined)),
      { onError, onLoad },
    );
    s.controller.load();
    await settled(s.controller, () => onLoad.mock.calls.length > 0);
    expect(onError).toHaveBeenCalledWith({
      code: 'query_failed',
      message: 'fixed message for query_failed',
      requestId: 'req_9',
      chartId: CHART_B,
    });
    expect(s.controller.getSnapshot().charts[CHART_B]?.status).toBe('error');
    expect(s.controller.getSnapshot().charts[CHART_A]?.status).toBe('ready');
    s.controller.dispose();
  });

  it('shows a dashboard-level error and emits onError when the dashboard fails to load', async () => {
    const onError = vi.fn();
    const s = make(() => errorResponse(404, 'not_found', 'req_1'), { onError });
    s.controller.load();
    await settled(s.controller, () => s.controller.getSnapshot().status === 'error');
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: 'not_found', requestId: 'req_1' }));
    expect(onError.mock.calls[0]?.[0]).not.toHaveProperty('chartId');
    s.controller.dispose();
  });

  it('emits onFilterChange for user changes, not for controlled mirroring, and requeries', async () => {
    const onFilterChange = vi.fn();
    const onLoad = vi.fn();
    const s = make(routes(), { onFilterChange, onLoad });
    s.controller.load();
    await settled(s.controller, () => onLoad.mock.calls.length > 0);
    const before = s.calls.length;

    s.controller.setFilters({ region: 'West' });
    expect(onFilterChange).toHaveBeenCalledWith({ region: 'West' });
    expect(s.controller.getFilters()).toEqual({ region: 'West' });
    await settled(s.controller, () => s.calls.filter((c) => c.method === 'POST').length >= 3 + 2);
    const requery = s.calls.slice(before);
    expect(requery.every((c) => (c.body as { filterValues: unknown }).filterValues !== undefined)).toBe(true);

    onFilterChange.mockClear();
    s.controller.setFilters({ region: 'West' }); // unchanged: no event, no requery
    s.controller.setFilters({ region: 'East' }, false); // mirroring: no event
    expect(onFilterChange).not.toHaveBeenCalled();
    expect(s.controller.getFilters()).toEqual({ region: 'East' });
    s.controller.dispose();
  });

  it('never sends fixed or undeclared filters', async () => {
    const onLoad = vi.fn();
    const s = make(routes(), { onLoad });
    s.controller.load();
    await settled(s.controller, () => onLoad.mock.calls.length > 0);
    s.controller.setFilters({ plan: 'free', hacker: 'x', region: 'West' });
    expect(s.controller.getFilters()).toEqual({ region: 'West' });
    await settled(s.controller, () => s.calls.filter((c) => (c.body as { filterValues?: unknown } | undefined)?.filterValues !== undefined).length >= 2);
    const sent = s.calls.filter((c) => (c.body as { filterValues?: unknown } | undefined)?.filterValues !== undefined);
    expect(sent.every((c) => JSON.stringify((c.body as { filterValues: unknown }).filterValues) === '{"region":"West"}')).toBe(true);
    s.controller.dispose();
  });

  it('aborts in-flight chart queries when the filters change', async () => {
    const onLoad = vi.fn();
    const signals: AbortSignal[] = [];
    const s = make(
      (c) => {
        if (c.method === 'GET') return json(200, dashboard());
        const kind = (c.body as { kind: string }).kind;
        if (kind === 'filter_options') return json(200, result([['West']]));
        signals.push(c.init.signal as AbortSignal);
        return new Promise<Response>((resolve, reject) => {
          (c.init.signal as AbortSignal).addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
          if (signals.length > 2) resolve(json(200, result([[1]])));
        });
      },
      { onLoad },
    );
    s.controller.load();
    await settled(s.controller, () => signals.length >= 2);
    s.controller.setFilters({ region: 'West' });
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(true);
    await settled(s.controller, () => Object.values(s.controller.getSnapshot().charts).every((x) => x.status === 'ready'));
    s.controller.dispose();
  });

  it('runs at most 6 chart queries at a time', async () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      ...dashboard().charts[0]!,
      id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      title: `C${i}`,
    }));
    let active = 0;
    let peak = 0;
    const onLoad = vi.fn();
    const s = make(
      async (c) => {
        if (c.method === 'GET') return json(200, dashboard({ charts: many, filters: [] }));
        active += 1;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 5));
        active -= 1;
        return json(200, result());
      },
      { onLoad },
    );
    s.controller.load();
    await settled(s.controller, () => onLoad.mock.calls.length > 0);
    expect(peak).toBeLessThanOrEqual(6);
    expect(peak).toBeGreaterThan(1);
    s.controller.dispose();
  });

  it('stops emitting after dispose', async () => {
    const onLoad = vi.fn();
    const s = make(routes(), { onLoad });
    s.controller.load();
    s.controller.dispose();
    await new Promise((r) => setTimeout(r, 30));
    expect(onLoad).not.toHaveBeenCalled();
  });
});

describe('rendering escapes tenant-controlled text', () => {
  it('renders titles, headers and cells as text, never as markup', async () => {
    const evil = '<img src=x onerror=alert(1)>';
    const tableResult: QueryResult = {
      columns: [
        { key: 'name', label: evil, role: 'dimension', type: 'string' },
        { key: 'm', label: '<script>alert(2)</script>', role: 'measure', type: 'measure' },
      ],
      rows: [[evil, 5]],
      rowCount: 1,
      truncated: false,
      cache: 'miss',
      durationMs: 1,
    };
    const base = dashboard();
    const chart = { ...base.charts[1]!, title: `<b onmouseover=x>T</b>${evil}` };
    const dash = dashboard({
      charts: [chart],
      filters: [{ id: 'region', label: evil, control: 'select' }],
      prefetched: { [chart.id]: tableResult },
    });
    const onLoad = vi.fn();
    const s = make(routes(dash), { onLoad });
    s.controller.load();
    await settled(s.controller, () => onLoad.mock.calls.length > 0);
    const html = renderToStaticMarkup(
      <DashboardView controller={s.controller} theme={theme} locale="en-IN" hideFilterBar={false} onFilters={() => undefined} />,
    );
    expect(html).not.toMatch(/<img|<script|<b /i);
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    s.controller.dispose();
  });

  it('renders INR lakh/crore formatting with en-IN grouping in KPI tiles', async () => {
    const base = dashboard();
    const kpi = base.charts[0]!;
    const dash = dashboard({ charts: [kpi], filters: [], prefetched: { [kpi.id]: result([[12345678.9]]) } });
    const onLoad = vi.fn();
    const s = make(routes(dash), { onLoad });
    s.controller.load();
    await settled(s.controller, () => onLoad.mock.calls.length > 0);
    const html = (n?: 'indian' | 'international') =>
      renderToStaticMarkup(
        <DashboardView controller={s.controller} theme={theme} locale="en-IN" numberNotation={n} hideFilterBar onFilters={() => undefined} />,
      );
    expect(html()).toContain('₹1,23,45,678.90');
    expect(html('international')).toContain('₹12,345,678.90');
    s.controller.dispose();
  });
});

describe('chart grain', () => {
  it('formats date dimensions by EmbedChart.grain', async () => {
    const dateResult: QueryResult = {
      columns: [
        { key: 'd', label: 'Month', role: 'dimension', type: 'date' },
        { key: 'm', label: 'Revenue', role: 'measure', type: 'measure' },
      ],
      rows: [['2026-01-01', 5]],
      rowCount: 1,
      truncated: false,
      cache: 'miss',
      durationMs: 1,
    };
    const render = async (grain?: 'month' | 'quarter' | 'year') => {
      const chart = { ...dashboard().charts[1]!, ...(grain ? { grain } : {}) };
      const dash = dashboard({ charts: [chart], filters: [], prefetched: { [chart.id]: dateResult } });
      const onLoad = vi.fn();
      const s = make(routes(dash), { onLoad });
      s.controller.load();
      await settled(s.controller, () => onLoad.mock.calls.length > 0);
      const html = renderToStaticMarkup(
        <DashboardView controller={s.controller} theme={theme} locale="en-IN" hideFilterBar onFilters={() => undefined} />,
      );
      s.controller.dispose();
      return html;
    };
    expect(await render()).toContain('2026-01-01');
    const month = await render('month');
    expect(month).toContain('>2026-01<');
    expect(month).not.toContain('2026-01-01');
    expect(await render('quarter')).toContain('2026-Q1');
    expect(await render('year')).toContain('>2026<');
  });

  it('renders Powered by Noesis branding badge unless showBranding is false', async () => {
    const base = dashboard();
    const chart = base.charts[0]!;
    const renderWithBranding = async (showBranding?: boolean) => {
      const dash = dashboard({
        charts: [chart],
        filters: [],
        prefetched: { [chart.id]: result([[42]]) },
        ...(showBranding === undefined ? {} : { showBranding }),
      });
      const onLoad = vi.fn();
      const s = make(routes(dash), { onLoad });
      s.controller.load();
      await settled(s.controller, () => onLoad.mock.calls.length > 0);
      const html = renderToStaticMarkup(
        <DashboardView controller={s.controller} theme={theme} locale="en-IN" hideFilterBar onFilters={() => undefined} />,
      );
      s.controller.dispose();
      return html;
    };
    expect(await renderWithBranding()).toContain('Powered by');
    expect(await renderWithBranding(true)).toContain('Powered by');
    expect(await renderWithBranding(false)).not.toContain('Powered by');
  });
});
