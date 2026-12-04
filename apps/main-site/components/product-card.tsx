import Link from 'next/link';
import { ArrowRight, Database, GitBranch, LayoutDashboard, Map, type LucideIcon } from 'lucide-react';
import type { Product } from '../content/marketing';
import { StatusPill } from './blocks';

const ICON: Record<Product['slug'], LucideIcon> = {
  lineage: Database,
  embed: LayoutDashboard,
  atlas: Map,
  gitql: GitBranch,
};

/** Product index card. The whole card is one link; cards in a row are equal height. */
export function ProductCard({ product }: { product: Product }) {
  const Icon = ICON[product.slug];
  return (
    <Link
      href={product.href}
      className="group flex h-full flex-col gap-4 rounded-xl border border-border bg-card p-6 shadow-sm transition-[border-color,box-shadow] duration-150 hover:border-input/60 hover:shadow-md"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex size-10 items-center justify-center rounded-md border border-border bg-background text-primary">
          <Icon aria-hidden="true" className="size-5" strokeWidth={1.75} />
        </span>
        {product.status === 'coming-soon' ? (
          <StatusPill>Coming soon</StatusPill>
        ) : product.status === 'early-access' ? (
          <StatusPill>Early access</StatusPill>
        ) : null}
      </div>
      <h3 className="text-h3 font-semibold">{product.name}</h3>
      <p className="text-sm text-pretty text-muted-foreground">{product.summary}</p>
      <p className="mt-auto border-t border-border pt-4 text-caption text-muted-foreground">
        <span className="font-medium text-foreground">For </span>
        {product.audience.charAt(0).toLowerCase() + product.audience.slice(1)}
      </p>
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-primary">
        Learn about {product.name}
        <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
