import type { ReactNode } from 'react';
import { CircleAlert, Inbox, type LucideIcon } from 'lucide-react';
import { cn } from '../lib/cn';
import { Skeleton } from '../components/skeleton';

interface StateProps {
  title: ReactNode;
  children?: ReactNode;
  icon?: LucideIcon;
  /** One primary action (Button or link). */
  action?: ReactNode;
  secondaryAction?: ReactNode;
  className?: string;
}

function Frame({ icon: Icon, title, children, action, secondaryAction, className, ...rest }: StateProps & { role?: 'alert' }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-6 py-10 text-center',
        className,
      )}
      {...rest}
    >
      {Icon ? (
        <span className="inline-flex size-10 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <Icon aria-hidden="true" className="size-5" />
        </span>
      ) : null}
      <div className="max-w-md">
        <p className="text-h3 text-foreground">{title}</p>
        {children ? <div className="mt-1 text-muted-foreground">{children}</div> : null}
      </div>
      {action || secondaryAction ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {action}
          {secondaryAction}
        </div>
      ) : null}
    </div>
  );
}

/** Nothing here yet: icon, title, body and one primary action. */
export function EmptyState({ icon = Inbox, ...props }: StateProps) {
  return <Frame icon={icon} {...props} />;
}

/** Something failed. Announced to assistive tech (`role="alert"`). */
export function ErrorState({ icon = CircleAlert, className, ...props }: StateProps) {
  return <Frame role="alert" icon={icon} className={cn('border-danger/40', className)} {...props} />;
}

export interface LoadingStateProps {
  /** Accessible label, announced politely. */
  label?: string;
  /** Number of skeleton rows. */
  rows?: number;
  /** Row height in px (reserve the final layout's size to avoid CLS). */
  rowHeight?: number;
  className?: string;
}

/** Skeleton rows with reserved size (no layout shift when content arrives). */
export function LoadingState({ label = 'Loading', rows = 3, rowHeight = 32, className }: LoadingStateProps) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={cn('flex flex-col gap-2', className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} style={{ height: rowHeight }} className="w-full" />
      ))}
    </div>
  );
}
