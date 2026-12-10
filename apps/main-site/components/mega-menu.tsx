'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, Menu, X } from 'lucide-react';
import { ProductIcon } from '@noesis/ui/brand/product-icon';
import { StatusBadge } from '@noesis/ui/brand/status-badge';
import { cn } from '@noesis/ui/lib/cn';
import type { ProductEntry } from '../lib/registry';
import { SignInLink } from './sign-in-link';

const triggerClass =
  'inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground';

/** Core products and Noesis Lab products, as the header menus show them. */
export interface NavProducts {
  readonly core: readonly ProductEntry[];
  readonly lab: readonly ProductEntry[];
}

const NAV_SECTIONS = [
  { key: 'core', title: 'Products', href: '/products', linkLabel: 'All products →' },
  { key: 'lab', title: 'Noesis Lab · in R&D', href: '/lab', linkLabel: 'About the Lab →' },
] as const;

export function ProductsMegaMenu({ products }: { products: NavProducts }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    function onPointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className={triggerClass}
      >
        <span>Products</span>
        <ChevronDown
          aria-hidden="true"
          className={cn('size-3.5 transition-transform duration-150', open && 'rotate-180')}
        />
      </button>

      {open ? (
        <div
          id={menuId}
          role="region"
          aria-label="Products and Noesis Lab"
          className="absolute left-0 top-full z-40 mt-2 w-[min(46rem,calc(100vw-2rem))] rounded-xl border border-border bg-popover p-5 text-popover-foreground shadow-lg"
        >
          <div className="grid gap-6 sm:grid-cols-2">
            {NAV_SECTIONS.map((section) => (
              <div key={section.key} className="flex flex-col gap-2">
                <Link
                  href={section.href}
                  onClick={() => setOpen(false)}
                  className="group flex items-baseline justify-between gap-2 border-b border-border pb-1.5"
                >
                  <span className="font-mono text-caption font-medium uppercase tracking-[0.12em] text-foreground group-hover:text-primary">
                    {section.title}
                  </span>
                  <span className="text-caption text-muted-foreground group-hover:text-foreground">
                    {section.linkLabel}
                  </span>
                </Link>
                <ul className="grid gap-1">
                  {products[section.key].map((p) => (
                    <li key={p.slug}>
                      <Link
                        href={`/products/${p.slug}`}
                        onClick={() => setOpen(false)}
                        className="flex items-start gap-2.5 rounded-lg p-2 transition-colors hover:bg-muted"
                      >
                        <ProductIcon slug={p.slug} family={p.family} surface="glyph" className="mt-0.5 size-4" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-foreground">{p.name}</span>
                            <StatusBadge status={p.status} />
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-caption text-muted-foreground">{p.oneLiner}</p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-border pt-3.5">
            <p className="text-caption text-muted-foreground">Lab projects are research and development, not for production use.</p>
            <Link
              href="/products"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              View all products
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function MobileNavMenu({
  products,
  links,
  signInHref,
}: {
  products: NavProducts;
  links: readonly { href: string; label: string }[];
  signInHref: string;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <div className="relative lg:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? 'Close menu' : 'Open menu'}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-2.5 text-sm font-medium sm:px-3"
      >
        {open ? <X aria-hidden="true" className="size-4" /> : <Menu aria-hidden="true" className="size-4" />}
        <span className="sr-only sm:not-sr-only">Menu</span>
      </button>

      {open ? (
        <nav
          id={panelId}
          aria-label="Mobile"
          className="absolute right-0 top-full z-40 mt-2 flex max-h-[80vh] w-72 flex-col gap-3 overflow-y-auto rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-lg"
        >
          {NAV_SECTIONS.map((section) => (
            <div key={section.key} className="grid gap-1">
              <Link
                href={section.href}
                onClick={() => setOpen(false)}
                className="px-2 py-1 font-mono text-caption font-medium uppercase tracking-[0.12em] text-muted-foreground"
              >
                {section.title}
              </Link>
              {products[section.key].map((p) => (
                <Link
                  key={p.slug}
                  href={`/products/${p.slug}`}
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm text-foreground hover:bg-muted"
                >
                  <span className="inline-flex items-center gap-2">
                    <ProductIcon slug={p.slug} family={p.family} surface="glyph" className="size-4" />
                    <span>{p.name}</span>
                  </span>
                  <StatusBadge status={p.status} />
                </Link>
              ))}
            </div>
          ))}
          <div className="grid gap-1 border-t border-border pt-2">
            <Link
              href="/products"
              onClick={() => setOpen(false)}
              className="rounded-md px-2 py-1.5 text-sm font-medium text-foreground hover:bg-muted"
            >
              All products
            </Link>
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {l.label}
              </Link>
            ))}
            <SignInLink
              signInHref={signInHref}
              className="mt-1 inline-flex h-9 items-center justify-center rounded-md bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            />
          </div>
        </nav>
      ) : null}
    </div>
  );
}

