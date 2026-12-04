import { cn } from '@noesis/ui/lib/cn';

/** Noesis mark (packages/ui/assets/noesis-mark.svg): a lineage path drawn as an N. */
export function NoesisMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn('size-7', className)}>
      <rect width="32" height="32" rx="7" style={{ fill: 'var(--primary)' }} />
      <path
        d="M10 22V10l12 12V10"
        fill="none"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ stroke: 'var(--primary-foreground)' }}
      />
      <circle cx="10" cy="22" r="2.75" style={{ fill: 'var(--primary-foreground)' }} />
      <circle cx="22" cy="10" r="2.75" style={{ fill: 'var(--primary-foreground)' }} />
    </svg>
  );
}
