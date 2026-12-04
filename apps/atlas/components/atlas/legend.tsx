import type { ReactNode } from 'react';
import { legendEntries, type Classing } from './classing';
import { formatCount } from './format';
import { metricDef, type MetricKey } from './metrics';

const NO_DATA_SWATCH = 'repeating-linear-gradient(135deg, var(--muted-foreground) 0 2px, transparent 2px 5px), var(--map-land)';

export function Legend({ metric, classing }: { metric: MetricKey; classing: Classing }): ReactNode {
  const entries = legendEntries(classing, formatCount);
  return (
    <figure className="m-0 rounded-lg border bg-card p-3 shadow-sm" aria-label={`Legend: ${metricDef(metric).label}`}>
      <figcaption className="text-small font-medium text-foreground">{metricDef(metric).label} per micro-market (quantile classes)</figcaption>
      <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-small tabular-nums">
        {entries.map((e) => (
          <li key={e.cls} className="flex items-center gap-2" title={`Class ${e.cls + 1}: ${e.label}`}>
            <span aria-hidden="true" className="inline-block size-4 shrink-0 rounded-sm border border-map-boundary/40" style={{ background: e.color }} />
            {e.label}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block size-4 shrink-0 rounded-sm border border-map-boundary/40" style={{ background: NO_DATA_SWATCH }} />
          No data
        </li>
        <li className="col-span-2 flex items-center gap-2 text-muted-foreground">
          <span aria-hidden="true" className="inline-block size-4 shrink-0 rounded-full border border-card bg-foreground/30" />
          Circles: aggregate feature count per micro-market
        </li>
      </ul>
    </figure>
  );
}
