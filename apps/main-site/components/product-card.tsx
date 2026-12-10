import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { ProductFrontmatter } from '@noesis/shared';
import { getFamilyAccent } from '@noesis/ui/brand/family-accent';
import { ProductIcon } from '@noesis/ui/brand/product-icon';
import { StatusBadge } from '@noesis/ui/brand/status-badge';
import { cn } from '@noesis/ui/lib/cn';

/** Product index card driven by the MDX product registry. */
export function ProductCard({ product }: { product: ProductFrontmatter }) {
  const accent = getFamilyAccent(product.family);
  return (
    <Link
      href={`/products/${product.slug}`}
      className="group relative flex h-full flex-col gap-4 overflow-hidden rounded-xl border border-border bg-card p-6 shadow-sm transition-[border-color,box-shadow] duration-150 hover:border-input/60 hover:shadow-md"
    >
      <span
        aria-hidden="true"
        className={cn('absolute inset-x-0 top-0 h-0.5 opacity-60 transition-opacity group-hover:opacity-100', accent.bgClass)}
      />
      <div className="flex items-center justify-between gap-2">
        <ProductIcon slug={product.slug} family={product.family} />
        <StatusBadge status={product.status} />
      </div>
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <h3 className="text-h3 font-semibold text-foreground">{product.name}</h3>
        <span className="text-caption text-muted-foreground">by Noesis</span>
      </div>
      <p className="text-sm text-pretty text-muted-foreground">{product.oneLiner}</p>
      {product.lab ? (
        <p className="font-mono text-caption text-muted-foreground">
          <span className="font-medium text-foreground">R&amp;D stage:</span> {product.lab.stage}
        </p>
      ) : null}
      {product.relationshipNote ? (
        <p className={cn('font-mono text-caption font-medium', accent.textClass)}>{product.relationshipNote}</p>
      ) : null}
      <p className="mt-auto border-t border-border pt-4 text-caption text-muted-foreground">
        <span className="font-medium text-foreground">For </span>
        {product.audience.charAt(0).toLowerCase() + product.audience.slice(1)}
      </p>
      <span className={cn('inline-flex items-center gap-1.5 text-sm font-medium', accent.textClass)}>
        Explore {product.name}
        <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
