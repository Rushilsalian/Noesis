import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { getFamilyAccent } from './family-accent';

export interface ProductIconProps {
  slug: string;
  family: string;
  className?: string | undefined;
  /** Render inside a bordered tinted tile (`tile`) or bare SVG (`glyph`). */
  surface?: 'tile' | 'glyph' | undefined;
}

function glyphFor(slug: string): ReactNode {
  switch (slug) {
    case 'lineage':
      return (
        <>
          <rect x="3" y="4" width="6" height="6" rx="1.5" />
          <rect x="15" y="4" width="6" height="6" rx="1.5" />
          <rect x="9" y="14" width="6" height="6" rx="1.5" />
          <path d="M6 10v2a2 2 0 0 0 2 2h1M18 10v2a2 2 0 0 1-2 2h-1" />
        </>
      );
    case 'embed':
      return (
        <>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M3 9h18M9 9v11" />
          <path d="M13 15l2-2 2 2 2-3" />
        </>
      );
    case 'gitql':
      return (
        <>
          <ellipse cx="9" cy="5" rx="6" ry="2.5" />
          <path d="M3 5v10c0 1.38 2.69 2.5 6 2.5" />
          <path d="M3 10c0 1.38 2.69 2.5 6 2.5" />
          <path d="M15 5v4" />
          <circle cx="18" cy="11.5" r="2" />
          <circle cx="18" cy="19.5" r="2" />
          <path d="M18 13.5v4" />
        </>
      );
    case 'atlas':
      return (
        <>
          <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6z" />
          <path d="M9 4v14M15 6v14" />
        </>
      );
    case 'terra':
      return (
        <>
          <path d="M12 3l9 4.5-9 4.5-9-4.5L12 3z" />
          <path d="M3 12l9 4.5 9-4.5" />
          <path d="M3 16.5L12 21l9-4.5" />
        </>
      );
    case 'patchwire':
      return (
        <>
          <circle cx="6" cy="6" r="2.5" />
          <circle cx="6" cy="18" r="2.5" />
          <circle cx="18" cy="12" r="2.5" />
          <path d="M6 8.5v7M8.5 6H14a4 4 0 0 1 4 4" />
        </>
      );
    case 'tandem':
      return (
        <>
          <rect x="3" y="5" width="11" height="10" rx="2" />
          <rect x="10" y="9" width="11" height="10" rx="2" />
          <path d="M7 9h3M14 15h3" />
        </>
      );
    case 'nook':
      return (
        <>
          <path d="M4 10l8-6 8 6v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-9z" />
          <rect x="9" y="13" width="6" height="7.5" rx="1" />
        </>
      );
    default:
      // Uniform geometric fallback for any newly added product MDX without custom SVG edits.
      return (
        <>
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M9 15V9l6 6V9" />
        </>
      );
  }
}

/** Consistent 24x24 geometric product icon, tinted by the product's family accent token. */
export function ProductIcon({ slug, family, className, surface = 'tile' }: ProductIconProps): ReactNode {
  const accent = getFamilyAccent(family);
  const svg = (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn(surface === 'tile' ? 'size-5' : 'size-5 shrink-0', accent.textClass, surface === 'glyph' && className)}
    >
      {glyphFor(slug)}
    </svg>
  );

  if (surface === 'glyph') return svg;

  return (
    <span
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-border bg-background',
        className,
      )}
    >
      {svg}
    </span>
  );
}
