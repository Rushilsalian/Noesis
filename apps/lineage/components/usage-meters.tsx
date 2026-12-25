import type { ReactNode } from 'react';
import type { LineageEntitlement } from '@noesis/lineage-server';

const resetFmt = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });

function Meter({ label, used, limit, note }: { label: string; used: number; limit: number; note?: string }): ReactNode {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : used > 0 ? 100 : 0;
  const full = used >= limit;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-small">
        <span className="font-medium text-foreground">{label}</span>
        <span className={full ? 'font-medium text-danger' : 'text-muted-foreground'}>
          {used.toLocaleString('en-IN')} / {limit.toLocaleString('en-IN')}
        </span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        className="mt-1 h-2 overflow-hidden rounded-full bg-muted"
      >
        <div className={`h-full ${full ? 'bg-danger' : 'bg-primary'}`} style={{ width: `${pct}%` }} />
      </div>
      {note ? <p className="mt-1 text-caption text-muted-foreground">{note}</p> : null}
    </div>
  );
}

/** Usage against the plan limits. Display only; the server enforces them on every gated route. */
export function UsageMeters({ entitlement }: { entitlement: LineageEntitlement }): ReactNode {
  const { limits, usage } = entitlement;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Meter
        label="Hosted scans this month"
        used={usage.hostedScansThisMonth}
        limit={limits.hostedScansPerMonth}
        note={`Resets ${resetFmt.format(new Date(entitlement.hostedScansResetAt))} (UTC).`}
      />
      <Meter label="Datasources" used={usage.datasources} limit={limits.datasources} />
      <Meter
        label="Stored scans"
        used={usage.storedScans}
        limit={limits.storedScans}
        note={`Kept ${limits.retentionDays} days.`}
      />
      <Meter label="Private workspace reports" used={usage.privateReports} limit={limits.privateReports} />
      <Meter label="Members" used={usage.members} limit={limits.members} />
    </div>
  );
}
