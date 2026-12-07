'use client';

import type { ReactNode } from 'react';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import type { AtlasAlert, AtlasWatch } from '@noesis/shared';
import { Badge } from '@noesis/ui/components/badge';
import { Button } from '@noesis/ui/components/button';
import { cn } from '@noesis/ui/lib/cn';

const METRIC_TEXT: Record<AtlasWatch['metric'], string> = {
  projects_total: 'Mapped features',
  units_launched: 'Tagged flats',
  completions_due: 'Planned completions',
};

export function AlertsPanel({
  watches,
  alerts,
  unreadCount,
  loading,
  error,
  regionNames,
  onSelectRegion,
  onRemoveWatch,
  onMarkRead,
  onClose,
  className,
}: {
  watches: readonly AtlasWatch[];
  alerts: readonly AtlasAlert[];
  unreadCount: number;
  loading: boolean;
  error: string | null;
  regionNames: ReadonlyMap<string, string>;
  onSelectRegion: (micromarketId: string) => void;
  onRemoveWatch: (watchId: string) => void;
  onMarkRead: (alertId?: string) => void;
  onClose: () => void;
  className?: string | undefined;
}): ReactNode {
  return (
    <section
      aria-label="Watched micro-markets and alerts"
      className={cn('flex flex-col gap-4 rounded-lg border bg-card p-4 shadow-sm', className)}
      data-testid="alerts-panel"
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-caption tracking-wide text-muted-foreground uppercase">Monitoring</p>
          <h2 className="flex items-center gap-2 text-h3 text-foreground">
            <Bell className="size-4" aria-hidden="true" />
            Watched alerts
            {unreadCount > 0 ? <Badge variant="secondary">{unreadCount} unread</Badge> : null}
          </h2>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          Close
        </Button>
      </header>

      {error ? (
        <p role="alert" className="rounded-md border border-danger/40 bg-danger/10 p-2 text-small text-danger">
          {error}
        </p>
      ) : null}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-small font-semibold text-foreground">Recent alerts ({alerts.length})</h3>
          {unreadCount > 0 ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => onMarkRead()}>
              <CheckCheck className="size-4" aria-hidden="true" />
              Mark all read
            </Button>
          ) : null}
        </div>
        {loading ? (
          <p className="text-small text-muted-foreground">Loading alerts…</p>
        ) : alerts.length === 0 ? (
          <p className="rounded-md bg-muted/60 p-3 text-small text-muted-foreground">
            No alerts triggered yet. Watch any micro-market below or from its detail view to get notified when activity changes.
          </p>
        ) : (
          <ul className="space-y-2">
            {alerts.map((a) => (
              <li
                key={a.id}
                className={cn(
                  'rounded-md border p-2.5 text-small',
                  a.readAt === null ? 'border-primary/40 bg-primary/5' : 'bg-background',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-foreground">{a.summary}</p>
                  {a.readAt === null ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => onMarkRead(a.id)}>
                      Read
                    </Button>
                  ) : null}
                </div>
                <div className="mt-1 flex items-center justify-between text-caption text-muted-foreground">
                  <span>{new Date(a.createdAt).toLocaleDateString('en-US', { dateStyle: 'medium' })}</span>
                  <button
                    type="button"
                    onClick={() => onSelectRegion(a.micromarketId)}
                    className="text-primary underline-offset-2 hover:underline"
                  >
                    Inspect micro-market
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2 border-t pt-3">
        <h3 className="text-small font-semibold text-foreground">Watched micro-markets ({watches.length})</h3>
        {watches.length === 0 ? (
          <p className="text-small text-muted-foreground">
            Select a micro-market on the map or list and click &ldquo;Watch micro-market&rdquo;.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {watches.map((w) => {
              const label = regionNames.get(w.micromarketId) ?? `${w.city} micro-market`;
              return (
                <li key={w.id} className="flex items-center justify-between gap-2 rounded-md border bg-background px-2.5 py-2 text-small">
                  <button
                    type="button"
                    onClick={() => onSelectRegion(w.micromarketId)}
                    className="min-w-0 flex-1 truncate text-left font-medium text-foreground hover:text-primary"
                  >
                    {label}{' '}
                    <span className="font-normal text-caption text-muted-foreground">
                      · {w.city} · {METRIC_TEXT[w.metric]}
                    </span>
                  </button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Stop watching ${label}`}
                    onClick={() => onRemoveWatch(w.id)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

