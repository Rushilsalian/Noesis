import { useMemo, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { NoesisChart, type ChartTheme } from '@noesis/charts';
import type { EmbedChart, EmbedFilter } from '@noesis/shared';
import type { DashboardController, OptionValue, Snapshot } from './controller';
import type { FilterValues, NumberNotation } from './types';

export interface DashboardViewProps {
  controller: DashboardController;
  theme: ChartTheme;
  locale: string;
  numberNotation?: NumberNotation | undefined;
  hideFilterBar: boolean;
  /** Called on user filter edits. */
  onFilters: (values: FilterValues) => void;
}

/**
 * The public chart description carries no query (spec section 2), so the chart builders get an empty
 * stub carrying only the time grain of the first dimension (`EmbedChart.grain`), which is all the
 * builders read to format date labels (month `2026-01`, quarter `2026-Q1`, year `2026`).
 */
export function stubQuery(grain?: 'day' | 'week' | 'month' | 'quarter' | 'year') {
  return {
    datasetId: '00000000-0000-4000-8000-000000000000',
    dimensions: grain ? [{ field: 'x', grain }] : [],
    measures: [],
    filters: [],
    sort: [],
    limit: 1,
  };
}

/** Row height unit in px for `position.h`. */
const ROW_PX = 56;

function chartHeight(c: EmbedChart): number {
  return Math.max(180, c.position.h * ROW_PX);
}

function Status({ kind, children }: { kind: 'loading' | 'error' | 'empty'; children: ReactNode }): ReactNode {
  return (
    <div
      className="nd-state"
      role={kind === 'error' ? 'alert' : 'status'}
      aria-live={kind === 'error' ? 'assertive' : 'polite'}
      aria-busy={kind === 'loading' ? true : undefined}
      data-state={kind}
    >
      {children}
    </div>
  );
}

function isRange(v: unknown): v is { from: string; to: string } {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function FilterControl({
  filter,
  value,
  options,
  optionsStatus,
  onChange,
}: {
  filter: EmbedFilter;
  value: FilterValues[string] | undefined;
  options: readonly OptionValue[];
  optionsStatus: 'loading' | 'ready' | 'error';
  onChange: (v: FilterValues[string] | undefined) => void;
}): ReactNode {
  const id = `nd-f-${filter.id}`;
  if (filter.fixedValue !== undefined) {
    const shown = Array.isArray(filter.fixedValue)
      ? filter.fixedValue.join(', ')
      : isRange(filter.fixedValue)
        ? `${filter.fixedValue.from} to ${filter.fixedValue.to}`
        : String(filter.fixedValue);
    return (
      <div className="nd-field">
        <span className="nd-fixed">
          {filter.label}: <strong>{shown}</strong>
        </span>
      </div>
    );
  }
  if (filter.control === 'date_range') {
    const r = isRange(value) ? value : { from: '', to: '' };
    const set = (from: string, to: string): void => onChange(from && to ? { from, to } : undefined);
    return (
      <fieldset className="nd-field">
        <legend>{filter.label}</legend>
        <div className="nd-range">
          <input
            type="date"
            aria-label={`${filter.label} from`}
            value={r.from.slice(0, 10)}
            max={r.to ? r.to.slice(0, 10) : undefined}
            onChange={(e) => set(e.currentTarget.value, r.to.slice(0, 10))}
          />
          <input
            type="date"
            aria-label={`${filter.label} to`}
            value={r.to.slice(0, 10)}
            min={r.from ? r.from.slice(0, 10) : undefined}
            onChange={(e) => set(r.from.slice(0, 10), e.currentTarget.value)}
          />
        </div>
      </fieldset>
    );
  }
  if (filter.control === 'select') {
    const current = Array.isArray(value) || isRange(value) || value === undefined ? -1 : options.findIndex((o) => o === value);
    return (
      <div className="nd-field">
        <label htmlFor={id}>{filter.label}</label>
        <select
          id={id}
          value={current}
          disabled={optionsStatus !== 'ready'}
          aria-busy={optionsStatus === 'loading' ? true : undefined}
          onChange={(e) => {
            const i = Number(e.currentTarget.value);
            const picked = options[i];
            onChange(i >= 0 && picked !== undefined ? picked : undefined);
          }}
        >
          <option value={-1}>{optionsStatus === 'loading' ? 'Loading…' : optionsStatus === 'error' ? 'Unavailable' : 'All'}</option>
          {options.map((o, i) => (
            <option key={i} value={i}>
              {String(o)}
            </option>
          ))}
        </select>
      </div>
    );
  }
  const selected = Array.isArray(value) ? value : [];
  return (
    <div className="nd-field nd-multi">
      <details>
        <summary>
          {filter.label}
          {selected.length > 0 ? ` (${selected.length})` : ''}
        </summary>
        <div className="nd-multi-list" role="group" aria-label={filter.label}>
          {optionsStatus === 'loading' ? <span>Loading…</span> : null}
          {optionsStatus === 'error' ? <span>Options unavailable.</span> : null}
          {options.map((o, i) => (
            <label key={i}>
              <input
                type="checkbox"
                checked={selected.includes(o)}
                onChange={(e) => {
                  const next = e.currentTarget.checked ? [...selected, o] : selected.filter((x) => x !== o);
                  onChange(next.length > 0 ? next : undefined);
                }}
              />
              {String(o)}
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}

function ChartCard({
  chart,
  snap,
  theme,
  locale,
  numberNotation,
  onRetry,
}: {
  chart: EmbedChart;
  snap: Snapshot;
  theme: ChartTheme;
  locale: string;
  numberNotation: NumberNotation | undefined;
  onRetry: (id: string) => void;
}): ReactNode {
  const slot = snap.charts[chart.id];
  const spec = useMemo(
    () => ({
      type: chart.type,
      title: chart.title,
      query: stubQuery(chart.grain),
      viz: numberNotation
        ? { ...chart.viz, valueFormat: { ...chart.viz.valueFormat, notation: numberNotation } }
        : chart.viz,
    }),
    [chart, numberNotation],
  );
  const col = `${chart.position.x + 1} / span ${chart.position.w}`;
  const height = chartHeight(chart);
  const isKpi = chart.type === 'kpi';
  const style = { '--nd-col': col } as CSSProperties;
  return (
    <section className="nd-card" style={style} aria-label={chart.title} data-kpi={isKpi ? '' : undefined} data-chart-id={chart.id}>
      {isKpi ? null : <h2 className="nd-title">{chart.title}</h2>}
      <NoesisChart
        spec={spec}
        result={slot?.result ?? null}
        theme={theme}
        locale={locale}
        loading={!slot || (slot.status === 'loading' && slot.result === null)}
        error={slot?.status === 'error' ? slot.error ?? '' : null}
        onRetry={() => onRetry(chart.id)}
        height={isKpi ? Math.min(height, 140) : height}
      />
    </section>
  );
}

/** Renders the dashboard snapshot. All text goes through React text nodes (no raw HTML). */
export function DashboardView({
  controller,
  theme,
  locale,
  numberNotation,
  hideFilterBar,
  onFilters,
}: DashboardViewProps): ReactNode {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);

  if (snap.status === 'loading' || (snap.status === 'ready' && !snap.dashboard)) {
    return <Status kind="loading">Loading dashboard…</Status>;
  }
  if (snap.status === 'error' || !snap.dashboard) {
    return (
      <Status kind="error">
        <div>
          <p style={{ margin: '0 0 8px' }}>{snap.error?.message ?? 'The dashboard could not be loaded.'}</p>
          <button type="button" className="nd-btn" onClick={() => controller.refresh()}>
            Retry
          </button>
        </div>
      </Status>
    );
  }
  const d = snap.dashboard;
  if (d.charts.length === 0) return <Status kind="empty">This dashboard has no charts yet.</Status>;

  const charts = [...d.charts].sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);
  const hasFilters = !hideFilterBar && d.filters.length > 0;
  const active = Object.keys(snap.filters).length > 0;
  return (
    <>
      {hasFilters ? (
        <form className="nd-filters" aria-label="Dashboard filters" onSubmit={(e) => e.preventDefault()}>
          {d.filters.map((f) => (
            <FilterControl
              key={f.id}
              filter={f}
              value={snap.filters[f.id]}
              options={snap.filterOptions[f.id]?.options ?? []}
              optionsStatus={snap.filterOptions[f.id]?.status ?? 'ready'}
              onChange={(v) => {
                const next = { ...snap.filters };
                if (v === undefined) delete next[f.id];
                else next[f.id] = v;
                onFilters(next);
              }}
            />
          ))}
          {active ? (
            <button type="button" className="nd-btn" onClick={() => onFilters({})}>
              Clear filters
            </button>
          ) : null}
        </form>
      ) : null}
      <div className="nd-grid">
        {charts.map((c) => (
          <ChartCard
            key={c.id}
            chart={c}
            snap={snap}
            theme={theme}
            locale={locale}
            numberNotation={numberNotation}
            onRetry={(id) => controller.retryChart(id)}
          />
        ))}
      </div>
      {d.showBranding !== false ? (
        <div className="nd-brand">
          Powered by{' '}
          <a href="https://noesis-site.vercel.app" target="_blank" rel="noopener noreferrer">
            Noesis
          </a>
        </div>
      ) : null}
    </>
  );
}
