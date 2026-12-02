export interface NavItem {
  href: 'datasources' | 'datasets' | 'dashboards';
  label: string;
}

const ALL: readonly NavItem[] = [
  { href: 'datasources', label: 'Datasources' },
  { href: 'datasets', label: 'Datasets' },
  { href: 'dashboards', label: 'Dashboards' },
];

/** Viewers are redirected away from Datasources, so the link is only shown to editors and above. */
export function navItems(editable: boolean): readonly NavItem[] {
  return editable ? ALL : ALL.filter((i) => i.href !== 'datasources');
}
