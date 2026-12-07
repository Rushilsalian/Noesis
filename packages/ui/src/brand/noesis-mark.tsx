import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface NoesisMarkProps {
  className?: string | undefined;
  /** Filled primary badge (default) or monochrome outline for inline/small use (works at 16 px). */
  variant?: 'badge' | 'outline' | undefined;
}

/** Master Noesis geometric symbol: N-path connecting source and target nodes. */
export function NoesisMark({ className, variant = 'badge' }: NoesisMarkProps): ReactNode {
  if (variant === 'outline') {
    return (
      <svg
        viewBox="0 0 32 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={cn('size-6 shrink-0', className)}
      >
        <rect x="2" y="2" width="28" height="28" rx="6" />
        <path d="M10 22V10l12 12V10" />
        <circle cx="10" cy="22" r="2.5" fill="currentColor" stroke="none" />
        <circle cx="22" cy="10" r="2.5" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn('size-7 shrink-0', className)}>
      <rect width="32" height="32" rx="7" style={{ fill: 'var(--primary)' }} />
      <path
        d="M10 22V10l12 12V10"
        fill="none"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ stroke: 'var(--primary-foreground)' }}
      />
      <circle cx="10" cy="22" r="2.75" style={{ fill: 'var(--primary-foreground)' }} />
      <circle cx="22" cy="10" r="2.75" style={{ fill: 'var(--primary-foreground)' }} />
    </svg>
  );
}

/** Master Noesis wordmark + symbol lockup. */
export function NoesisWordmark({
  className,
  markClassName,
  variant = 'badge',
}: {
  className?: string | undefined;
  markClassName?: string | undefined;
  variant?: 'badge' | 'outline' | undefined;
}): ReactNode {
  return (
    <span className={cn('inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight', className)}>
      <NoesisMark className={markClassName} variant={variant} />
      <span>Noesis</span>
    </span>
  );
}
