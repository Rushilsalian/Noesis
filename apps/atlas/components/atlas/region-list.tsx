'use client';

import type { ReactNode } from 'react';
import type { MicromarketFeatureProperties, MicromarketSummary } from '@noesis/shared';
import { ATLAS_MAX_COMPARE } from '@noesis/shared';
import { formatCount } from './format';
import { metricDef, metricOfRow, type MetricKey } from './metrics';
import { FOCUS } from './ui';

/** Keyboard- and screen-reader-friendly alternative to clicking the map. */
export function RegionList({
  regions,
  summary,
  metric,
  selectedId,
  compareIds,
  onOpen,
  onToggleCompare,
}: {
  regions: readonly MicromarketFeatureProperties[];
  summary: MicromarketSummary | null;
  metric: MetricKey;
  selectedId: string | null;
  compareIds: readonly string[];
  onOpen: (id: string, trigger: HTMLElement) => void;
  onToggleCompare: (id: string) => void;
}): ReactNode {
  const rows = new Map((summary?.rows ?? []).map((r) => [r.micromarketId, r]));
  const sorted = [...regions].sort((a, b) => a.name.localeCompare(b.name, 'en'));
  const full = compareIds.length >= ATLAS_MAX_COMPARE;
  return (
    <div className="overflow-x-auto rounded-md border border-border" tabIndex={0} role="region" aria-label="Micro-market list, scrollable">
      <table className="w-full min-w-96 text-left text-sm">
        <caption className="sr-only">Micro-markets with {metricDef(metric).label}. Open one for detail or tick up to {ATLAS_MAX_COMPARE} to compare.</caption>
        <thead className="border-b border-border text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">Micro-market</th>
            <th scope="col" className="px-3 py-2 font-medium">District</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">{metricDef(metric).label}</th>
            <th scope="col" className="px-3 py-2 font-medium">Compare</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const row = rows.get(r.id);
            const checked = compareIds.includes(r.id);
            return (
              <tr key={r.id} className={r.id === selectedId ? 'bg-primary/10' : ''}>
                <th scope="row" className="px-3 py-1 font-medium">
                  <button
                    type="button"
                    onClick={(e) => onOpen(r.id, e.currentTarget)}
                    aria-pressed={r.id === selectedId}
                    className={`min-h-11 text-left underline-offset-2 hover:underline ${FOCUS}`}
                  >
                    {r.name}
                  </button>
                </th>
                <td className="px-3 py-1 text-muted-foreground">{r.district}</td>
                <td className="px-3 py-1 text-right tabular-nums">{row ? formatCount(metricOfRow(row, metric)) : 'No data'}</td>
                <td className="px-3 py-1">
                  <label className="flex min-h-11 min-w-11 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!checked && full}
                      onChange={() => onToggleCompare(r.id)}
                      className="size-4 accent-primary"
                    />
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
