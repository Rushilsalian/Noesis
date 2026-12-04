import type { ReactNode } from 'react';
import { legendEntries, type Classing } from './classing';
import { formatCount } from './format';
import { metricDef, type MetricKey } from './metrics';

export function Legend({ metric, classing }: { metric: MetricKey; classing: Classing }): ReactNode {
  const entries = legendEntries(classing, formatCount);
  return (
    <figure className="m-0" aria-label={`Legend: ${metricDef(metric).label}`}>
      <figcaption className="text-xs font-medium">{metricDef(metric).label} per micro-market (quantile classes)</figcaption>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {entries.map((e) => (
          <li key={e.cls} className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block size-4 rounded-sm border border-border" style={{ background: e.color }} />
            {e.label}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="inline-block size-4 rounded-sm border border-border"
            style={{ background: 'repeating-linear-gradient(135deg, #94a3b8 0 2px, transparent 2px 5px)' }}
          />
          No data
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block size-4 rounded-full border border-background bg-foreground/30" />
          Circles: aggregate project count per micro-market
        </li>
      </ul>
    </figure>
  );
}
