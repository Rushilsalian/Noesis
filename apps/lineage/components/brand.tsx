import Link from 'next/link';
import type { ReactNode } from 'react';
import { ProductLockup } from '@noesis/ui/brand/product-lockup';
import { cn } from '@noesis/ui/lib/cn';

/** Brand link to the Lineage home page using the shared ProductLockup. */
export function Brand({ as: Tag = 'span', className }: { as?: 'h1' | 'span'; className?: string }): ReactNode {
  return (
    <Tag className={cn('text-body font-semibold tracking-tight text-foreground', className)}>
      <Link href="/" className="inline-flex items-center rounded-sm">
        <ProductLockup slug="lineage" name="Lineage" family="data" size="sm" />
      </Link>
    </Tag>
  );
}
