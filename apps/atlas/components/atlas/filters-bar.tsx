'use client';

import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { ATLAS_CITY_META, ATLAS_MAX_RANGE_MONTHS, type AtlasCity } from '@noesis/shared';
import { Button } from '@noesis/ui/components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@noesis/ui/components/popover';
import { CHECKBOX, FIELD } from './controls';
import { METRICS, STATUS_OPTIONS, type MetricKey } from './metrics';

export interface FilterState {
  from: string;
  to: string;
  statuses: string[];
}

const LABEL = 'flex flex-col gap-1 text-caption font-medium text-muted-foreground';

export function FiltersBar({
  city,
  metric,
  filters,
  rangeError,
  onCity,
  onMetric,
  onFilters,
}: {
  city?: AtlasCity;
  metric: MetricKey;
  filters: FilterState;
  rangeError: string | null;
  onCity?: (c: AtlasCity) => void;
  onMetric: (m: MetricKey) => void;
  onFilters: (f: FilterState) => void;
}): ReactNode {
  const toggle = (s: string): void => {
    const has = filters.statuses.includes(s);
    onFilters({ ...filters, statuses: has ? filters.statuses.filter((x) => x !== s) : [...filters.statuses, s] });
  };
  return (
    <form className="flex flex-col gap-2 rounded-lg border bg-card p-3 shadow-sm" aria-label="Map filters" onSubmit={(e) => e.preventDefault()}>
      <div className="flex flex-wrap items-end gap-3">
        {onCity && city ? (
          <label className={`${LABEL} min-w-36`}>
            City
            <select aria-label="City" value={city} onChange={(e) => onCity(e.target.value as AtlasCity)} className={FIELD}>
              {(Object.keys(ATLAS_CITY_META) as AtlasCity[]).map((code) => (
                <option key={code} value={code}>
                  {ATLAS_CITY_META[code].label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className={`${LABEL} min-w-44 flex-1 sm:max-w-64`}>
          Metric
          <select value={metric} onChange={(e) => onMetric(e.target.value as MetricKey)} className={FIELD}>
            {METRICS.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL}>
          From month
          <input type="month" value={filters.from} max={filters.to} onChange={(e) => onFilters({ ...filters, from: e.target.value })} className={`${FIELD} tabular-nums`} />
        </label>
        <label className={LABEL}>
          To month
          <input type="month" value={filters.to} min={filters.from} onChange={(e) => onFilters({ ...filters, to: e.target.value })} className={`${FIELD} tabular-nums`} />
        </label>
        <Popover>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" className="self-end">
              Category: {filters.statuses.length === 0 ? 'all' : `${filters.statuses.length} selected`}
              <ChevronDown aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-56 p-2">
            <div role="group" aria-label="Feature category" className="flex flex-col">
              {STATUS_OPTIONS.map((s) => (
                <label key={s} className="flex min-h-8 cursor-pointer items-center gap-2 rounded-sm px-1 text-small hover:bg-accent">
                  <input type="checkbox" checked={filters.statuses.includes(s)} onChange={() => toggle(s)} className={CHECKBOX} />
                  {s}
                </label>
              ))}
            </div>
            <Button type="button" size="sm" variant="ghost" className="mt-1 w-full justify-start" onClick={() => onFilters({ ...filters, statuses: [] })}>
              Clear (all categories)
            </Button>
          </PopoverContent>
        </Popover>
      </div>
      {rangeError ? (
        <p role="alert" className="text-small text-danger">
          {rangeError}
        </p>
      ) : (
        <p className="text-caption text-muted-foreground">Up to {ATLAS_MAX_RANGE_MONTHS} months. Default is the last 24 months.</p>
      )}
    </form>
  );
}
