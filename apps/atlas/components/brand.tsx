import './focus.css';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@noesis/ui/lib/cn';

/** The Noesis mark (an N drawn as a lineage path), inheriting the current text colour. */
export function NoesisMark({ className }: { className?: string }): ReactNode {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn('size-6 shrink-0', className)}
    >
      <rect x="1.5" y="1.5" width="29" height="29" rx="6" />
      <path d="M10 22V10l12 12V10" />
      <circle cx="10" cy="22" r="2.25" fill="currentColor" stroke="none" />
      <circle cx="22" cy="10" r="2.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Brand link to the landing page. `as` picks the heading level so a page keeps one h1. */
export function Brand({ as: Tag = 'span', className }: { as?: 'h1' | 'span'; className?: string }): ReactNode {
  return (
    <Tag className={cn('text-body font-semibold tracking-tight text-foreground', className)}>
      <Link href="/" className="inline-flex items-center gap-2 rounded-sm">
        <NoesisMark className="text-primary" />
        Noesis Atlas
      </Link>
    </Tag>
  );
}
