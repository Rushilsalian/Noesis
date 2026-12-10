import type { ReactNode } from 'react';
import { PRODUCT_STATUS_META, type ProductStatus } from '@noesis/shared';
import { cn } from '../lib/cn';

const DOT_CLASS: Readonly<Record<ProductStatus, string>> = {
  live: 'bg-success',
  beta: 'bg-warning',
  'early-access': 'bg-highlight',
  exploring: 'bg-muted-foreground',
  research: 'bg-family-developer-ai',
};

export interface StatusBadgeProps {
  status: ProductStatus;
  className?: string | undefined;
}

/** Single source of truth for product lifecycle status badges. */
export function StatusBadge({ status, className }: StatusBadgeProps): ReactNode {
  const meta = PRODUCT_STATUS_META[status];
  return (
    <span
      title={meta.description}
      className={cn(
        'inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-0.5 font-mono text-caption font-medium text-foreground whitespace-nowrap',
        className,
      )}
    >
      <span aria-hidden="true" className={cn('size-1.5 rounded-full', DOT_CLASS[status])} />
      <span>{meta.label}</span>
    </span>
  );
}
