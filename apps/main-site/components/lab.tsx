import Link from 'next/link';
import { FlaskConical } from 'lucide-react';
import type { ProductLab } from '@noesis/shared';
import { ProductIcon } from '@noesis/ui/brand/product-icon';
import { StatusBadge } from '@noesis/ui/brand/status-badge';
import { cn } from '@noesis/ui/lib/cn';
import type { ProductEntry } from '../lib/registry';

/** One-line explanation of Noesis Lab, shared by every surface that shows Lab products. */
export const LAB_DESCRIPTION =
  'Noesis Lab holds the projects we are still researching and building. They are not for production use, even where a preview is deployed. Our core products are Lineage, GitQL and Embed.';

/** Banner on a Lab product's page: says plainly that it is in R&D, and what stage the repo is at. */
export function LabNotice({ name, lab, className }: { name: string; lab: ProductLab; className?: string }) {
  return (
    <aside
      aria-label={`${name} is in Noesis Lab`}
      className={cn('rounded-xl border border-border bg-card/70 p-5 text-sm text-pretty', className)}
    >
      <p className="flex flex-wrap items-center gap-2 font-mono text-caption font-medium uppercase tracking-[0.12em] text-foreground">
        <FlaskConical aria-hidden="true" className="size-4 text-family-developer-ai" />
        Noesis Lab · R&amp;D stage: {lab.stage}
      </p>
      <p className="mt-2 text-muted-foreground">{lab.summary}</p>
      <p className="mt-2 text-muted-foreground">
        Not for production use.{' '}
        <Link href="/lab" className="text-primary underline underline-offset-4 hover:no-underline">
          About Noesis Lab
        </Link>
      </p>
    </aside>
  );
}

/** Compact list of Lab products with their R&D stage, for the homepage and products page. */
export function LabList({ products }: { products: readonly ProductEntry[] }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
      {products.map((p) => (
        <li key={p.slug}>
          <Link
            href={`/products/${p.slug}`}
            className="flex flex-col gap-2 p-5 transition-colors hover:bg-muted sm:flex-row sm:items-center sm:gap-5"
          >
            <span className="flex min-w-40 items-center gap-2.5">
              <ProductIcon slug={p.slug} family={p.family} surface="glyph" className="size-4" />
              <span className="text-sm font-semibold text-foreground">{p.name}</span>
            </span>
            <span className="flex-1 text-sm text-pretty text-muted-foreground">{p.oneLiner}</span>
            <span className="flex shrink-0 items-center gap-3">
              {p.lab ? <span className="font-mono text-caption text-muted-foreground">{p.lab.stage}</span> : null}
              <StatusBadge status={p.status} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
