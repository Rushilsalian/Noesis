import type { ReactNode } from 'react';
import { BTN } from './ui';

export function LoadingState({ label }: { label: string }): ReactNode {
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-3 p-4 text-sm text-muted-foreground">
      <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-border border-t-primary" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: (() => void) | undefined }): ReactNode {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-md border border-danger p-4 text-sm">
      <p>{message}</p>
      {onRetry ? (
        <button type="button" onClick={onRetry} className={BTN}>
          Try again
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }): ReactNode {
  return (
    <div className="rounded-md border border-dashed border-border p-6 text-sm">
      <p className="font-medium">{title}</p>
      {children ? <div className="mt-1 text-muted-foreground">{children}</div> : null}
    </div>
  );
}

export function NotEnabledState(): ReactNode {
  return (
    <section className="rounded-lg border border-border p-6" aria-labelledby="atlas-not-enabled">
      <h2 id="atlas-not-enabled" className="text-xl font-semibold tracking-tight">
        Atlas is not enabled for your workspace
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Atlas is available on request. Ask the Noesis team to enable it, or pick another workspace above.
      </p>
    </section>
  );
}
