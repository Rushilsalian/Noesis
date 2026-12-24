'use client';

import { useState } from 'react';
import { cn } from '@noesis/ui/lib/cn';

interface Tenant {
  readonly id: string;
  readonly name: string;
  readonly bars: readonly (readonly [label: string, value: number])[];
}

/** Fictional customers with invented numbers; labelled as sample data in the UI. */
const TENANTS: readonly Tenant[] = [
  { id: 'northside', name: 'Northside Clinic', bars: [['Mon', 62], ['Tue', 81], ['Wed', 74], ['Thu', 96], ['Fri', 58]] },
  { id: 'lakeview', name: 'Lakeview Dental', bars: [['Mon', 24], ['Tue', 31], ['Wed', 45], ['Thu', 28], ['Fri', 39]] },
  { id: 'harbour', name: 'Harbour Physio', bars: [['Mon', 48], ['Tue', 40], ['Wed', 33], ['Thu', 52], ['Fri', 71]] },
];
const MAX = 100;

/** Embed's core idea, playable: one dashboard, and the signed-in customer decides which rows it gets. */
export function TenantDemo() {
  const [tenant, setTenant] = useState<Tenant>(TENANTS[0]!);
  const total = tenant.bars.reduce((sum, [, v]) => sum + v, 0);

  return (
    <figure className="mk-paper overflow-hidden rounded-lg border-2 border-foreground bg-background text-foreground">
      <div className="border-b border-border p-4 sm:px-6">
        <p id="tenant-demo-label" className="text-small text-muted-foreground">
          Signed in to your product as
        </p>
        <div role="group" aria-labelledby="tenant-demo-label" className="mt-2 flex flex-wrap gap-2">
          {TENANTS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={t.id === tenant.id}
              onClick={() => setTenant(t)}
              className={cn(
                'min-h-10 rounded-md border px-3 text-small font-semibold transition-colors',
                t.id === tenant.id
                  ? 'border-line-embed bg-line-embed text-background'
                  : 'border-input bg-background hover:bg-muted',
              )}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>
      <div className="p-4 sm:p-6">
        <div className="flex items-baseline justify-between gap-4">
          <p className="font-semibold">Appointments this week</p>
          <p aria-live="polite" className="text-h2 font-bold tabular-nums">
            {total}
          </p>
        </div>
        <ul className="mt-5 grid h-44 grid-cols-5 gap-3">
          {tenant.bars.map(([day, value]) => (
            <li key={day} className="flex min-h-0 flex-col items-center justify-end gap-1.5 text-small">
              <span className="tabular-nums">{value}</span>
              <span className="flex min-h-0 w-full flex-1 items-end">
                <span
                  aria-hidden="true"
                  className="w-full origin-bottom bg-line-embed transition-[height] duration-300 ease-out"
                  style={{ height: `${(value / MAX) * 100}%` }}
                />
              </span>
              <span className="text-muted-foreground">{day}</span>
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="border-t border-border bg-muted px-4 py-4 sm:px-6">
        <p className="overflow-x-auto font-mono text-small whitespace-nowrap">
          WHERE clinic_id = <strong className="font-bold text-line-embed">&apos;{tenant.id}&apos;</strong>
        </p>
        <p className="mt-1 text-small text-pretty text-muted-foreground">
          Added on the server from a signed token. The browser cannot change it. Sample data.
        </p>
      </figcaption>
    </figure>
  );
}
