import { describe, expect, it } from 'vitest';
import { navItems } from './nav-items';

describe('navItems', () => {
  it('shows every section to editors', () => {
    expect(navItems(true).map((i) => i.href)).toEqual([
      'datasources',
      'datasets',
      'dashboards',
      'settings/embed',
      'settings/billing',
    ]);
  });
  it('hides Datasources and Embed settings from viewers', () => {
    expect(navItems(false).map((i) => i.href)).toEqual(['datasets', 'dashboards', 'settings/billing']);
  });
});
