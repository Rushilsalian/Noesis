import Link from 'next/link';
import type { Product } from '../content/marketing';

export function ProductCard({ product }: { product: Product }) {
  return (
    <article className="flex flex-col gap-3 rounded-lg border border-border bg-background p-6">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">{product.name}</h3>
        {product.status === 'coming-soon' ? (
          <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">
            Coming soon
          </span>
        ) : product.status === 'early-access' ? (
          <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">
            Early access
          </span>
        ) : null}
      </div>
      <p>{product.summary}</p>
      <p className="text-sm text-muted">
        <span className="font-medium text-foreground">Who it is for: </span>
        {product.audience}
      </p>
      <Link
        href={product.href}
        className="mt-auto w-fit rounded-md font-medium text-accent underline"
      >
        Learn about {product.name}
      </Link>
    </article>
  );
}
