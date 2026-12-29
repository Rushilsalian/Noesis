import { useId, type ReactNode } from 'react';
import { Button } from '@noesis/ui/components/button';
import { Checkbox } from '@noesis/ui/components/checkbox';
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
import { SlidersIcon } from './icons';

interface FilterPanelProps {
  index: GraphIndex;
  filters: Filters;
  onChange(next: Filters): void;
  /** Whether each schema is currently expanded in the graph (same action as the in-canvas button). */
  expanded: ReadonlyMap<string, boolean>;
  onToggleCluster(key: string): void;
  /** ER view: it always shows tables and their keys, so only the schema filter applies. */
  schemasOnly?: boolean;
}

function Group({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 font-mono text-caption uppercase tracking-wide text-muted-foreground">{legend}</legend>
      <div className="flex flex-col">{children}</div>
    </fieldset>
  );
}

/** A >= 28 px tall label row; the whole row toggles the checkbox. */
function Check({
  label,
  checked,
  onChange,
  trailing,
}: {
  label: string;
  checked: boolean;
  onChange(): void;
  trailing?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex min-h-7 items-center gap-2 rounded-sm px-1 hover:bg-accent">
      <Checkbox id={id} checked={checked} onCheckedChange={onChange} className="size-6 rounded-sm" />
      <label htmlFor={id} className="flex min-h-7 min-w-0 flex-1 cursor-pointer items-center text-sm text-foreground">
        <span className="truncate">{label}</span>
      </label>
      {trailing}
    </div>
  );
}

export function FilterPanel({ index, filters, onChange, expanded, onToggleCluster, schemasOnly = false }: FilterPanelProps) {
  const active = schemasOnly
    ? Number(filters.schemas.size !== index.schemas.length)
    : activeFilterCount(index, filters);
  return (
    <details className="group relative">
      <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-md border border-input bg-card px-3 text-sm font-medium text-foreground shadow-sm outline-none hover:bg-accent focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring group-open:bg-accent [&::-webkit-details-marker]:hidden">
        <SlidersIcon className="size-4" />
        {`Filters${active > 0 ? ` (${active})` : ''}`}
      </summary>
      <div className="fixed inset-x-2 z-20 mt-1 grid max-h-[70vh] grid-cols-1 gap-4 overflow-auto rounded-md border bg-popover p-3 text-popover-foreground shadow-lg sm:absolute sm:inset-x-auto sm:left-0 sm:w-[34rem] sm:grid-cols-2">
        {schemasOnly ? null : (
        <>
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
        </>
        )}
        <Group legend="Schema">
          <div className="mb-1 flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onChange({ ...filters, schemas: new Set(index.schemas) })}
            >
              All
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => onChange({ ...filters, schemas: new Set() })}>
              None
            </Button>
          </div>
          <div className="flex max-h-48 flex-col overflow-auto">
            {index.schemas.map((s) => {
              const isExpanded = expanded.get(s) ?? false;
              return (
                <Check
                  key={s}
                  label={clusterLabel(s)}
                  checked={filters.schemas.has(s)}
                  onChange={() => onChange({ ...filters, schemas: toggleInSet(filters.schemas, s) })}
                  trailing={schemasOnly ? undefined : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${clusterLabel(s)} in the graph`}
                      onClick={() => onToggleCluster(s)}
                    >
                      {isExpanded ? 'Collapse' : 'Expand'}
                    </Button>
                  )}
                />
              );
            })}
          </div>
        </Group>
        <div className="sm:col-span-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={active === 0}
            onClick={() => onChange(createDefaultFilters(index))}
          >
            Reset filters
          </Button>
        </div>
      </div>
    </details>
  );
}
