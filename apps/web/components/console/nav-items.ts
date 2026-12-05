export interface NavItem {
  href: 'datasources' | 'datasets' | 'dashboards' | 'settings/embed' | 'settings/billing';
  label: string;
}

const ALL: readonly NavItem[] = [
  { href: 'datasources', label: 'Datasources' },
  { href: 'datasets', label: 'Datasets' },
  { href: 'dashboards', label: 'Dashboards' },
  { href: 'settings/embed', label: 'Embed settings' },
  { href: 'settings/billing', label: 'Billing & usage' },
];

const EDITOR_ONLY: ReadonlySet<NavItem['href']> = new Set(['datasources', 'settings/embed']);

/**
 * Viewers are redirected away from Datasources and have no use for Embed settings, so those links are
 * only shown to editors and above. Editors who open Embed settings see an ask-an-admin note; only
 * owners and admins can manage keys and origins.
 */
export function navItems(editable: boolean): readonly NavItem[] {
  return editable ? ALL : ALL.filter((i) => !EDITOR_ONLY.has(i.href));
}
