'use client';

import type { ReactNode } from 'react';
import type { MicromarketFeatureProperties, MicromarketSummary } from '@noesis/shared';
import { ATLAS_MAX_COMPARE } from '@noesis/shared';
import { Button } from '@noesis/ui/components/button';
import { cn } from '@noesis/ui/lib/cn';
import { CHECKBOX } from './controls';
import { formatCount } from './format';
import { metricDef, metricOfRow, type MetricKey } from './metrics';

/** Keyboard- and screen-reader-friendly alternative to clicking the map. */
export function RegionList({
  regions,
  summary,
  metric,
  selectedId,
  compareIds,
  onOpen,
  onToggleCompare,
  className,
}: {
  regions: readonly MicromarketFeatureProperties[];
  summary: MicromarketSummary | null;
  metric: MetricKey;
  selectedId: string | null;
  compareIds: readonly string[];
  onOpen: (id: string, trigger: HTMLElement) => void;
  onToggleCompare: (id: string) => void;
  className?: string | undefined;
}): ReactNode {
  const rows = new Map((summary?.rows ?? []).map((r) => [r.micromarketId, r]));
  const sorted = [...regions].sort((a, b) => a.name.localeCompare(b.name, 'en'));
  const full = compareIds.length >= ATLAS_MAX_COMPARE;
  return (
    <div
      className={cn('min-h-0 overflow-auto rounded-lg border bg-card shadow-sm', className)}
      tabIndex={0}
      role="region"
      aria-label="Micro-market list, scrollable"
    >
      <table className="w-full text-left text-small">
        <caption className="sr-only">Micro-markets with {metricDef(metric).label}. Open one for detail or tick up to {ATLAS_MAX_COMPARE} to compare.</caption>
        <thead className="sticky top-0 z-10 border-b bg-card text-caption text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">Micro-market</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">{metricDef(metric).label}</th>
            <th scope="col" className="px-3 py-2 font-medium">Compare</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const row = rows.get(r.id);
            const checked = compareIds.includes(r.id);
            return (
              <tr key={r.id} className={cn('border-b last:border-0', r.id === selectedId && 'bg-primary/10')}>
                <th scope="row" className="px-1 py-0.5 font-medium">
                  <Button
                    type="button"
                    variant="ghost"
                    size="default"
                    onClick={(e) => onOpen(r.id, e.currentTarget)}
                    aria-pressed={r.id === selectedId}
                    className="h-auto min-h-8 justify-start px-2 py-1 text-left font-medium whitespace-normal"
                  >
                    {r.name}
                  </Button>
                  <span className="block px-2 pb-1 text-caption font-normal text-muted-foreground">{r.district}</span>
                </th>
                <td className="px-3 py-0.5 text-right tabular-nums">{row ? formatCount(metricOfRow(row, metric)) : 'No data'}</td>
                <td className="px-3 py-0.5">
                  <label className="flex min-h-8 min-w-8 cursor-pointer items-center justify-center">
                    <input type="checkbox" checked={checked} disabled={!checked && full} onChange={() => onToggleCompare(r.id)} className={CHECKBOX} />
                    <span className="sr-only">Compare {r.name}</span>
                  </label>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
