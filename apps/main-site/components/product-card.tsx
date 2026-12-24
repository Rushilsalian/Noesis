import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { ProductFrontmatter } from '@noesis/shared';
import { ProductIcon } from '@noesis/ui/brand/product-icon';
import { StatusBadge } from '@noesis/ui/brand/status-badge';
import { cn } from '@noesis/ui/lib/cn';
import { getLineColour } from './line-colour';

/** Product sign driven by the MDX registry: a plate in the product's line colour, then what it does. */
export function ProductCard({ product }: { product: ProductFrontmatter }) {
  const { band } = getLineColour(product.slug);
  return (
    <Link
      href={`/products/${product.slug}`}
      className="group flex w-full flex-col overflow-hidden rounded-lg border border-border bg-background transition-colors hover:border-foreground"
    >
      <div
        className={cn(
          'flex items-center justify-between gap-2 px-5 py-4 text-foreground',
          band === 'ink' ? 'bg-muted' : `mk-band-${band} bg-background`,
        )}
      >
        <span className="flex items-center gap-2.5">
          <ProductIcon slug={product.slug} family={product.family} surface="glyph" className="size-6" />
          <h3 className="text-h3">{product.name}</h3>
        </span>
        <StatusBadge status={product.status} />
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <p className="text-pretty">{product.oneLiner}</p>
        {product.lab ? (
          <p className="text-small text-muted-foreground">
            <span className="font-semibold text-foreground">R&amp;D stage:</span> {product.lab.stage}
          </p>
        ) : null}
        {product.relationshipNote ? <p className="text-small font-semibold">{product.relationshipNote}</p> : null}
        <p className="text-small text-pretty text-muted-foreground">
          For {product.audience.charAt(0).toLowerCase() + product.audience.slice(1)}
        </p>
        <span className="mt-auto inline-flex items-center gap-1.5 pt-2 font-semibold underline-offset-4 group-hover:underline">
          Explore {product.name}
          <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}
