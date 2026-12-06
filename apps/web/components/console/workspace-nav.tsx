'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  BookOpen,
  CreditCard,
  Database,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  Table2,
  type LucideIcon,
} from 'lucide-react';
import { Sidebar, type SidebarLinkProps, type SidebarSection } from '@noesis/ui/layout/sidebar';

import { navItems, type NavItem } from './nav-items';

const ICONS: Record<NavItem['href'], LucideIcon> = {
  datasources: Database,
  datasets: Table2,
  dashboards: LayoutDashboard,
  'settings/embed': KeyRound,
  'settings/billing': CreditCard,
};

/** Keeps the stable `nav-*` test ids on the sidebar links. */
function NavLink({ href, className, children, ...rest }: SidebarLinkProps): ReactNode {
  const tail = href.split('/').slice(3).join('-');
  return (
    <Link href={href} prefetch={false} className={className} data-testid={`nav-${tail || 'overview'}`} {...rest}>
      {children}
    </Link>
  );
}

export function WorkspaceNav({
  slug,
  editable,
  workspaceName,
}: {
  slug: string;
  editable: boolean;
  workspaceName: string;
}): ReactNode {
  const pathname = usePathname();
  const base = `/app/${slug}`;
  const isCurrent = (href: string): boolean => pathname === href || pathname.startsWith(`${href}/`);
  const items = navItems(editable);
  const toItem = (item: NavItem) => ({
    href: `${base}/${item.href}`,
    label: item.label,
    icon: ICONS[item.href],
    current: isCurrent(`${base}/${item.href}`),
  });
  const sections: SidebarSection[] = [
    {
      id: 'home',
      items: [{ href: base, label: 'Overview', icon: LayoutGrid, current: pathname === base }],
    },
    {
      id: 'build',
      label: 'Build',
      items: items.filter((i) => !i.href.startsWith('settings/')).map(toItem),
    },
    ...(items.some((i) => i.href === 'settings/embed')
      ? [{ id: 'embed', label: 'Embed', items: items.filter((i) => i.href === 'settings/embed').map(toItem) }]
      : []),
    {
      id: 'billing',
      label: 'Workspace',
      items: items.filter((i) => i.href === 'settings/billing').map(toItem),
    },
    {
      id: 'help',
      label: 'Help',
      items: [{ href: '/docs/embed', label: 'Embed docs', icon: BookOpen }],
    },
  ];
  return (
    <Sidebar
      sections={sections}
      linkComponent={NavLink}
      header={
        <div className="px-2 pt-1">
          <p className="font-mono text-caption tracking-wide text-muted-foreground uppercase">Workspace</p>
          <p className="truncate text-sm font-medium text-foreground" title={workspaceName}>
            {workspaceName}
          </p>
        </div>
      }
    />
  );
}
