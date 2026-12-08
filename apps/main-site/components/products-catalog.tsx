'use client';

import { useMemo, useState } from 'react';
import { PRODUCT_STATUS_META, type FamilyFrontmatter, type ProductFrontmatter, type ProductStatus } from '@noesis/shared';
import { cn } from '@noesis/ui/lib/cn';
import { ProductCard } from './product-card';

const STATUS_OPTIONS: readonly ProductStatus[] = ['live', 'beta', 'early-access', 'exploring'];

const chipBase =
  'inline-flex h-8 items-center rounded-full border px-3 text-caption font-medium transition-colors';

export function ProductsCatalog({
  families,
  products,
}: {
  families: readonly FamilyFrontmatter[];
  products: readonly ProductFrontmatter[];
}) {
  const [familyFilter, setFamilyFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProductStatus>('all');

  const availableStatuses = useMemo(
    () => STATUS_OPTIONS.filter((s) => products.some((p) => p.status === s)),
    [products],
  );

  const filtered = useMemo(
    () =>
      products.filter((p) => {
        if (familyFilter !== 'all' && p.family !== familyFilter) return false;
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        return true;
      }),
    [products, familyFilter, statusFilter],
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by family">
          <span className="mr-1 font-mono text-caption uppercase tracking-wider text-muted-foreground">Family</span>
          <button
            type="button"
            aria-pressed={familyFilter === 'all'}
            onClick={() => setFamilyFilter('all')}
            className={cn(
              chipBase,
              familyFilter === 'all'
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-background text-muted-foreground hover:text-foreground',
            )}
          >
            All ({products.length})
          </button>
          {families.map((f) => (
            <button
              key={f.slug}
              type="button"
              aria-pressed={familyFilter === f.slug}
              onClick={() => setFamilyFilter(f.slug)}
              className={cn(
                chipBase,
                familyFilter === f.slug
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground',
              )}
            >
              {f.name}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
          <span className="mr-1 font-mono text-caption uppercase tracking-wider text-muted-foreground">Status</span>
          <button
            type="button"
            aria-pressed={statusFilter === 'all'}
            onClick={() => setStatusFilter('all')}
            className={cn(
              chipBase,
              statusFilter === 'all'
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-background text-muted-foreground hover:text-foreground',
            )}
          >
            All
          </button>
          {availableStatuses.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={statusFilter === s}
              onClick={() => setStatusFilter(s)}
              className={cn(
                chipBase,
                statusFilter === s
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground',
              )}
            >
              {PRODUCT_STATUS_META[s].label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center">
          <p className="text-body font-medium text-foreground">No products match those filters.</p>
          <button
            type="button"
            onClick={() => {
              setFamilyFilter('all');
              setStatusFilter('all');
            }}
            className="mt-4 inline-flex h-9 items-center rounded-md border border-input bg-background px-4 text-sm font-medium text-foreground hover:bg-muted"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <li key={p.slug} className="flex">
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

