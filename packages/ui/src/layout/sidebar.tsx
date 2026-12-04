import type { ComponentType, ReactNode } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { cn } from '../lib/cn';

export interface SidebarItem {
  href: string;
  label: string;
  icon?: LucideIcon;
  /** Marks the current page (`aria-current="page"`). */
  current?: boolean;
}

export interface SidebarSection {
  id: string;
  label?: string;
  items: readonly SidebarItem[];
  /** Render as a native disclosure (<details>), open by default. */
  collapsible?: boolean;
  defaultOpen?: boolean;
}

export interface SidebarLinkProps {
  href: string;
  className?: string;
  'aria-current'?: 'page';
  children: ReactNode;
}

export interface SidebarProps {
  sections: readonly SidebarSection[];
  /** Workspace switcher or brand, above the sections. */
  header?: ReactNode;
  footer?: ReactNode;
  /** Link component (e.g. next/link). Defaults to <a>. */
  linkComponent?: ComponentType<SidebarLinkProps>;
  className?: string;
}

function DefaultLink({ href, className, children, ...rest }: SidebarLinkProps) {
  return (
    <a href={href} className={className} {...rest}>
      {children}
    </a>
  );
}

const itemClass =
  'flex min-h-8 items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground aria-[current=page]:bg-muted aria-[current=page]:font-medium aria-[current=page]:text-foreground';

/** Section navigation. Server-compatible (no client state); sections collapse with <details>. */
export function Sidebar({ sections, header, footer, linkComponent, className }: SidebarProps) {
  const Link = linkComponent ?? DefaultLink;
  const list = (items: readonly SidebarItem[]) => (
    <ul className="flex flex-col gap-0.5">
      {items.map(({ href, label, icon: Icon, current }) => (
        <li key={href}>
          <Link href={href} className={itemClass} {...(current ? { 'aria-current': 'page' as const } : {})}>
            {Icon ? <Icon aria-hidden="true" className="size-4 shrink-0" /> : null}
            <span className="truncate">{label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <div className={cn('flex h-full flex-col gap-4 p-3', className)}>
      {header}
      <div className="flex flex-1 flex-col gap-4">
        {sections.map((s) =>
          s.collapsible && s.label ? (
            <details key={s.id} open={s.defaultOpen ?? true} className="group">
              <summary className="flex min-h-7 cursor-pointer list-none items-center justify-between rounded-sm px-2 font-mono text-caption tracking-wide text-muted-foreground uppercase [&::-webkit-details-marker]:hidden">
                {s.label}
                <ChevronDown aria-hidden="true" className="size-3.5 transition-transform group-open:rotate-180" />
              </summary>
              <div className="mt-1">{list(s.items)}</div>
            </details>
          ) : (
            <div key={s.id}>
              {s.label ? (
                <p className="px-2 pb-1 font-mono text-caption tracking-wide text-muted-foreground uppercase">
                  {s.label}
                </p>
              ) : null}
              {list(s.items)}
            </div>
          ),
        )}
      </div>
      {footer}
    </div>
  );
}
