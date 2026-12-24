'use client';

import { useState } from 'react';
import { cn } from '@noesis/ui/lib/cn';

interface Commit {
  readonly label: string;
  readonly note: string;
  readonly x: number;
  readonly y: number;
}

/** A made-up schema change, labelled as an example in the UI. */
const COMMITS: readonly Commit[] = [
  { label: 'baseline', note: 'Three columns, on main.', x: 50, y: 118 },
  { label: 'add column', note: 'One column added on the branch. main is unchanged.', x: 190, y: 48 },
  { label: 'add index', note: 'An index on the new column, reviewed with it.', x: 330, y: 48 },
  { label: 'merge', note: 'Both changes reach main as one reviewed plan.', x: 470, y: 118 },
];

const ROWS: readonly { readonly name: string; readonly type: string; readonly since: number }[] = [
  { name: 'id', type: 'bigint', since: 0 },
  { name: 'customer_id', type: 'bigint', since: 0 },
  { name: 'total', type: 'numeric(12,2)', since: 0 },
  { name: 'coupon_code', type: 'text', since: 1 },
  { name: 'ix_orders_coupon_code', type: 'index', since: 2 },
];

/** GitQL's core idea, playable: step through a branch and see the table at each commit. */
export function SchemaTimeline() {
  const [at, setAt] = useState(2);
  const commit = COMMITS[at]!;

  return (
    <figure className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-card text-foreground">
      <svg viewBox="0 0 520 150" aria-hidden="true" className="h-auto w-full px-2 pt-4">
        <g fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M50 118 H505" style={{ stroke: 'var(--input)' }} />
          <path d="M50 118 H80 L150 48 H370 L440 118 H470" pathLength={1} className="mk-draw" style={{ stroke: 'var(--line-gitql)' }} />
        </g>
        {COMMITS.map((c, i) => (
          <circle
            key={c.label}
            cx={c.x}
            cy={c.y}
            r={9}
            strokeWidth={3.5}
            className="mk-route cursor-pointer"
            onClick={() => setAt(i)}
            style={{ fill: i === at ? 'var(--signal)' : 'var(--card)', stroke: 'var(--foreground)' }}
          />
        ))}
      </svg>
      <div role="group" aria-label="Choose a commit" className="grid grid-cols-2 gap-2 px-4 pt-3 pb-4 sm:grid-cols-4">
        {COMMITS.map((c, i) => (
          <button
            key={c.label}
            type="button"
            aria-pressed={i === at}
            onClick={() => setAt(i)}
            className={cn(
              'min-h-10 rounded-md border px-2 text-small font-medium transition-colors',
              i === at ? 'border-primary bg-primary text-primary-foreground' : 'border-input hover:bg-accent',
            )}
          >
            {c.label}
          </button>
        ))}
      </div>
      <figcaption className="mt-auto border-t border-border px-4 pt-3.5 pb-4">
        <p aria-live="polite" className="text-small">
          <span className="font-mono font-semibold">orders</span> at {commit.label}. {commit.note}
        </p>
        <ul className="mt-3 grid font-mono text-[0.75rem]">
          {ROWS.map((r) => {
            const present = r.since <= at;
            const fresh = r.since === at && at > 0;
            return (
              <li
                key={r.name}
                aria-hidden={!present}
                className={cn(
                  'flex justify-between gap-4 border-t border-border py-1.5 transition-opacity duration-300',
                  !present && 'opacity-0',
                  fresh && 'text-line-gitql',
                )}
              >
                <span>
                  {fresh ? '+ ' : ''}
                  {r.name}
                </span>
                <span className={fresh ? undefined : 'text-muted-foreground'}>{r.type}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-caption text-muted-foreground">Example schema.</p>
      </figcaption>
    </figure>
  );
}
