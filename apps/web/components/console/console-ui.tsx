'use client';

import Link from 'next/link';
import { Fragment, useId, type ReactNode } from 'react';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@noesis/ui/components/breadcrumb';
import { defaultTheme, type ChartTheme } from '@noesis/charts';
import { Badge as UiBadge } from '@noesis/ui/components/badge';
import { buttonVariants } from '@noesis/ui/components/button';
import { inputClass } from '@noesis/ui/components/input';
import { cn } from '@noesis/ui/lib/cn';
import { Table, TableBody, TableCaption, TableHead, TableHeader, TableRow } from '@noesis/ui/components/table';
import { PageHeader as UiPageHeader } from '@noesis/ui/layout/page-header';

/** Native `<select>` (kept native: keyboard, mobile pickers and the e2e `option` locators). */
export const selectClass = cn(inputClass, 'pr-8');
export const secondaryButton = buttonVariants({ variant: 'outline' });
export const dangerButton = cn(
  buttonVariants({ variant: 'outline', size: 'sm' }),
  'border-danger/50 text-danger hover:bg-danger/10 hover:text-danger',
);
/** Native checkbox/radio: token accent colour, 16 px box inside a >= 24 px label row. */
export const checkClass = 'size-4 shrink-0 accent-primary';

/**
 * Chart theme for console charts: the @noesis/ui CSS-variable theme. ChartCanvas resolves it
 * against computed styles and re-resolves when the OS scheme or the html light/dark class changes.
 */
export function useChartTheme(): ChartTheme {
  return defaultTheme;
}

export const PageHeader = UiPageHeader;

/** Label + control + hint/error wiring. `children` receives ids for aria attributes. */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  children: (p: { id: string; describedBy: string | undefined; invalid: true | undefined }) => ReactNode;
}): ReactNode {
  const id = useId();
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      {children({ id, describedBy, invalid: error ? true : undefined })}
      {error ? (
        <p id={`${id}-err`} className="text-small text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-small text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const BADGE_TONES = {
  ok: 'border-success/50 text-success',
  warn: 'border-warning/50 text-warning',
  bad: 'border-danger/50 text-danger',
  neutral: 'text-muted-foreground',
} as const;

export function Badge({
  tone = 'neutral',
  children,
  testId,
}: {
  tone?: keyof typeof BADGE_TONES;
  children: ReactNode;
  testId?: string;
}): ReactNode {
  return (
    <UiBadge variant="outline" data-testid={testId} className={BADGE_TONES[tone]}>
      {children}
    </UiBadge>
  );
}

export interface ListColumn {
  label: string;
  /** Hide below the sm breakpoint so the list fits 360 px without scrolling. */
  hideOnMobile?: boolean;
  /** Visually hide the header text (action columns). */
  srOnly?: boolean;
  className?: string;
}

/** Bordered table for resource lists. Rows are caller-rendered `<TableRow>`s (they carry the test ids). */
export function ListTable({
  caption,
  columns,
  testId,
  children,
}: {
  caption: string;
  columns: readonly ListColumn[];
  testId?: string;
  children: ReactNode;
}): ReactNode {
  return (
    <div className="rounded-lg border bg-card">
      <Table data-testid={testId}>
        <TableCaption className="sr-only">{caption}</TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {columns.map((c) => (
              <TableHead
                key={c.label}
                scope="col"
                className={cn('px-4 font-mono text-caption tracking-wide text-muted-foreground uppercase', c.hideOnMobile && 'hidden sm:table-cell', c.className)}
              >
                <span className={c.srOnly ? 'sr-only' : undefined}>{c.label}</span>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </div>
  );
}

/** Breadcrumb trail for detail and editor pages. The last item is the current page. */
export function Crumbs({ items }: { items: readonly { label: string; href?: string }[] }): ReactNode {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        {items.map((it, i) => {
          const last = i === items.length - 1;
          return (
            <Fragment key={`${it.label}-${i}`}>
              <BreadcrumbItem>
                {last || !it.href ? (
                  <BreadcrumbPage>{it.label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link href={it.href}>{it.label}</Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
              {last ? null : <BreadcrumbSeparator />}
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
