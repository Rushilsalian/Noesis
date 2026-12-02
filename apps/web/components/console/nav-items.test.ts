import { describe, expect, it } from 'vitest';
import { navItems } from './nav-items';

describe('navItems', () => {
  it('shows every section to editors', () => {
    expect(navItems(true).map((i) => i.href)).toEqual(['datasources', 'datasets', 'dashboards']);
  });
  it('hides Datasources from viewers', () => {
    expect(navItems(false).map((i) => i.href)).toEqual(['datasets', 'dashboards']);
  });
});
