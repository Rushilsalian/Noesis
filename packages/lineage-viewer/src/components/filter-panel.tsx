import type { ReactNode } from 'react';
import {
  ALL_EDGE_KINDS,
  ALL_NODE_TYPES,
  ALL_PARSE_STATUSES,
  activeFilterCount,
  createDefaultFilters,
  toggleInSet,
  type Filters,
} from '../filters';
import { clusterLabel, type GraphIndex } from '../model';

interface FilterPanelProps {
  index: GraphIndex;
  filters: Filters;
  onChange(next: Filters): void;
}

function Group({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {legend}
      </legend>
      <div className="flex flex-col gap-1">{children}</div>
    </fieldset>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange(): void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-foreground">
      <input type="checkbox" checked={checked} onChange={onChange} className="size-4 accent-primary" />
      <span className="truncate">{label}</span>
    </label>
  );
}

export function FilterPanel({ index, filters, onChange }: FilterPanelProps) {
  const active = activeFilterCount(index, filters);
  return (
    <details className="relative">
      <summary className="cursor-pointer list-none rounded-md border border-border bg-card px-3 py-1.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        Filters{active > 0 ? ` (${active})` : ''}
      </summary>
      <div className="absolute left-0 z-20 mt-1 grid max-h-[70vh] w-[min(92vw,34rem)] grid-cols-1 gap-4 overflow-auto rounded-md border border-border bg-card p-3 shadow-lg sm:grid-cols-2">
        <Group legend="Object type">
          {ALL_NODE_TYPES.map((t) => (
            <Check
              key={t}
              label={t}
              checked={filters.nodeTypes.has(t)}
              onChange={() => onChange({ ...filters, nodeTypes: toggleInSet(filters.nodeTypes, t) })}
            />
          ))}
        </Group>
        <Group legend="Edge kind">
          {ALL_EDGE_KINDS.map((k) => (
            <Check
              key={k}
              label={k}
              checked={filters.edgeKinds.has(k)}
              onChange={() => onChange({ ...filters, edgeKinds: toggleInSet(filters.edgeKinds, k) })}
            />
          ))}
        </Group>
        <Group legend="Parse status">
          {ALL_PARSE_STATUSES.map((s) => (
            <Check
              key={s}
              label={s}
              checked={filters.parseStatuses.has(s)}
              onChange={() => onChange({ ...filters, parseStatuses: toggleInSet(filters.parseStatuses, s) })}
            />
          ))}
        </Group>
        <Group legend="Schema">
          <div className="mb-1 flex gap-2">
            <button
              type="button"
              className="rounded border border-border px-2 py-0.5 text-xs"
              onClick={() => onChange({ ...filters, schemas: new Set(index.schemas) })}
            >
              All
            </button>
            <button
              type="button"
              className="rounded border border-border px-2 py-0.5 text-xs"
              onClick={() => onChange({ ...filters, schemas: new Set() })}
            >
              None
            </button>
          </div>
          <div className="flex max-h-48 flex-col gap-1 overflow-auto">
            {index.schemas.map((s) => (
              <Check
                key={s}
                label={clusterLabel(s)}
                checked={filters.schemas.has(s)}
                onChange={() => onChange({ ...filters, schemas: toggleInSet(filters.schemas, s) })}
              />
            ))}
          </div>
        </Group>
        <div className="sm:col-span-2">
          <button
            type="button"
            disabled={active === 0}
            onClick={() => onChange(createDefaultFilters(index))}
            className="rounded border border-border px-2 py-1 text-sm disabled:opacity-50"
          >
            Reset filters
          </button>
        </div>
      </div>
    </details>
  );
}
