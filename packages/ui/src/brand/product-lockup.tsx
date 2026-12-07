import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { ProductIcon } from './product-icon';

export interface ProductLockupProps {
  slug: string;
  name: string;
  family: string;
  /** Show the geometric product icon alongside the lockup. */
  showIcon?: boolean | undefined;
  /** Compact inline lockup for app headers (`sm`) or prominent display lockup (`md`). */
  size?: 'sm' | 'md' | undefined;
  className?: string | undefined;
}

/**
 * Endorsed product lockup: `<Product> by Noesis`.
 * Single component shared across marketing pages and product apps so new products need zero design work.
 */
export function ProductLockup({
  slug,
  name,
  family,
  showIcon = true,
  size = 'md',
  className,
}: ProductLockupProps): ReactNode {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      {showIcon ? (
        <ProductIcon
          slug={slug}
          family={family}
          surface={size === 'sm' ? 'glyph' : 'tile'}
          className={size === 'sm' ? 'size-5' : 'size-9'}
        />
      ) : null}
      <span className="inline-flex flex-wrap items-baseline gap-x-1.5 leading-tight">
        <span className={cn('font-semibold tracking-tight text-foreground', size === 'sm' ? 'text-sm' : 'text-lg')}>
          {name}
        </span>
        <span className={cn('font-normal text-muted-foreground', size === 'sm' ? 'text-caption' : 'text-small')}>
          by Noesis
        </span>
      </span>
    </span>
  );
}
