'use client';

import type { ReactNode } from 'react';
import { ATLAS_MAX_RANGE_MONTHS } from '@noesis/shared';
import { METRICS, STATUS_OPTIONS, type MetricKey } from './metrics';
import { INPUT, FOCUS } from './ui';

export interface FilterState {
  from: string;
  to: string;
  statuses: string[];
}

export function FiltersBar({
  metric,
  filters,
  rangeError,
  onMetric,
  onFilters,
}: {
  metric: MetricKey;
  filters: FilterState;
  rangeError: string | null;
  onMetric: (m: MetricKey) => void;
  onFilters: (f: FilterState) => void;
}): ReactNode {
  const toggle = (s: string): void => {
    const has = filters.statuses.includes(s);
    onFilters({ ...filters, statuses: has ? filters.statuses.filter((x) => x !== s) : [...filters.statuses, s] });
  };
  return (
    <form className="flex flex-col gap-3" aria-label="Map filters" onSubmit={(e) => e.preventDefault()}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-44 flex-1 flex-col gap-1 text-xs font-medium">
          Metric
          <select value={metric} onChange={(e) => onMetric(e.target.value as MetricKey)} className={INPUT}>
            {METRICS.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          From month
          <input
            type="month"
            value={filters.from}
            max={filters.to}
            onChange={(e) => onFilters({ ...filters, from: e.target.value })}
            className={INPUT}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          To month
          <input
            type="month"
            value={filters.to}
            min={filters.from}
            onChange={(e) => onFilters({ ...filters, to: e.target.value })}
            className={INPUT}
          />
        </label>
        <details className="relative">
          <summary className={`flex min-h-11 cursor-pointer list-none items-center rounded-md border border-border px-3 text-sm ${FOCUS}`}>
            Status: {filters.statuses.length === 0 ? 'all' : `${filters.statuses.length} selected`}
          </summary>
          <fieldset className="absolute z-20 mt-1 min-w-48 rounded-md border border-border bg-background p-3 shadow-md">
            <legend className="sr-only">Project status</legend>
            {STATUS_OPTIONS.map((s) => (
              <label key={s} className="flex min-h-9 items-center gap-2 text-sm">
                <input type="checkbox" checked={filters.statuses.includes(s)} onChange={() => toggle(s)} className="size-4 accent-primary" />
                {s}
              </label>
            ))}
            <button
              type="button"
              onClick={() => onFilters({ ...filters, statuses: [] })}
              className={`mt-1 min-h-9 text-xs underline ${FOCUS}`}
            >
              Clear (all statuses)
            </button>
          </fieldset>
        </details>
      </div>
      {rangeError ? (
        <p role="alert" className="text-sm text-danger">
          {rangeError}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">Up to {ATLAS_MAX_RANGE_MONTHS} months. Default is the last 24 months.</p>
      )}
    </form>
  );
}
