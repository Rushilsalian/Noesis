import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { cn } from '../lib/cn';

export interface StatDelta {
  /** Display text, e.g. "+4.2%". */
  value: string;
  direction: 'up' | 'down' | 'flat';
  /** Whether the change is good, bad or neutral (colours are never the only cue). */
  tone?: 'positive' | 'negative' | 'neutral';
  /** Context, e.g. "vs last month". */
  label?: string;
}

export interface StatTileProps {
  label: ReactNode;
  value: ReactNode;
  delta?: StatDelta;
  hint?: ReactNode;
  className?: string;
}

const ICONS = { up: ArrowUpRight, down: ArrowDownRight, flat: Minus } as const;
const DIRECTION_TEXT = { up: 'Up', down: 'Down', flat: 'No change' } as const;
const TONE = { positive: 'text-success', negative: 'text-danger', neutral: 'text-muted-foreground' } as const;

/** KPI tile: mono eyebrow label, tabular value, delta with icon and text. */
export function StatTile({ label, value, delta, hint, className }: StatTileProps) {
  const Icon = delta ? ICONS[delta.direction] : null;
  return (
    <div className={cn('flex flex-col gap-1 rounded-lg border bg-card p-4', className)}>
      <p className="font-mono text-caption tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className="text-h2 text-foreground tabular-nums">{value}</p>
      {delta && Icon ? (
        <p className={cn('inline-flex items-center gap-1 text-small', TONE[delta.tone ?? 'neutral'])}>
          <Icon aria-hidden="true" className="size-4" />
          <span className="sr-only">{DIRECTION_TEXT[delta.direction]}</span>
          <span className="tabular-nums">{delta.value}</span>
          {delta.label ? <span className="text-muted-foreground">{delta.label}</span> : null}
        </p>
      ) : null}
      {hint ? <p className="text-small text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
