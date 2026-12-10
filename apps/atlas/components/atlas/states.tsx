import './backdrop.css';
import type { ReactNode } from 'react';
import { CircleAlert, Loader2, Lock, MapPinned } from 'lucide-react';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Button } from '@noesis/ui/components/button';
import { Skeleton } from '@noesis/ui/components/skeleton';
import { EmptyState as UiEmptyState } from '@noesis/ui/layout/states';

/** Small status line: spinner and text. The spinner stops under reduced motion (global rule). */
export function LoadingState({ label }: { label: string }): ReactNode {
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-2 p-3 text-small text-muted-foreground">
      <Loader2 aria-hidden="true" className="size-4 animate-spin" />
      <span>{label}</span>
    </div>
  );
}

/** Placeholder for the map frame: the contour backdrop shows through, with a reserved size. */
export function MapPlaceholder({ label }: { label: string }): ReactNode {
  return (
    <div role="status" aria-live="polite" className="atlas-map-backdrop flex h-full min-h-72 w-full items-center justify-center">
      <span className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-small text-muted-foreground shadow-sm">
        <Loader2 aria-hidden="true" className="size-4 animate-spin" />
        {label}
      </span>
    </div>
  );
}

/** Reserved-size skeleton rows for panels and tables. */
export function RowsSkeleton({ rows = 3, rowHeight = 32, label }: { rows?: number; rowHeight?: number; label: string }): ReactNode {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="flex flex-col gap-2">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} style={{ height: rowHeight }} className="w-full" />
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: (() => void) | undefined }): ReactNode {
  return (
    <Alert variant="destructive">
      <CircleAlert aria-hidden="true" />
      <AlertDescription className="text-foreground">
        <p>{message}</p>
        {onRetry ? (
          <Button type="button" size="sm" variant="outline" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}

export function EmptyState({ title, children, className }: { title: string; children?: ReactNode; className?: string }): ReactNode {
  return (
    <UiEmptyState icon={MapPinned} title={title} className={className ?? 'py-8'}>
      {children}
    </UiEmptyState>
  );
}

export function NotEnabledState(): ReactNode {
  return (
    <div className="mx-auto w-full max-w-xl p-4 sm:p-8">
      <UiEmptyState icon={Lock} title="Atlas is not enabled for your workspace">
        Atlas is a Noesis Lab research preview, available by invitation. Ask the Noesis team to enable it, or pick
        another workspace above.
      </UiEmptyState>
    </div>
  );
}
