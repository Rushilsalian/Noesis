import { describe, expect, it } from 'vitest';
import { TableRef } from './datasource';
import { DEMO_SOURCE_TABLES, isAllowedDemoSource, isDatasetSourceAllowed } from './dataset';

describe('demo source pinning', () => {
  it('allows exactly the two demo tables', () => {
    expect(DEMO_SOURCE_TABLES).toHaveLength(2);
    expect(isAllowedDemoSource({ schema: 'public', table: 'noesis_demo_orders' })).toBe(true);
    expect(isAllowedDemoSource({ schema: 'public', table: 'noesis_demo_customers' })).toBe(true);
  });

  it.each([
    ['pg_catalog', 'pg_proc'],
    ['information_schema', 'tables'],
    ['public', 'noesis_workspaces'],
    ['public', 'profiles'],
    ['PUBLIC', 'noesis_demo_orders'],
    ['public', 'NOESIS_DEMO_ORDERS'],
    ['public', '"noesis_demo_orders"'],
    ['public', 'noesis_demo_orders '],
    ['public', 'noesis_demo_orders\u0000'],
    ['public.noesis_demo_orders', 'x'],
  ])('rejects %s.%s for demo', (schema, table) => {
    expect(isDatasetSourceAllowed('demo', { schema, table })).toBe(false);
  });

  it('TableRef is strict: unknown keys such as database are rejected', () => {
    expect(TableRef.safeParse({ schema: 'public', table: 't' }).success).toBe(true);
    expect(TableRef.safeParse({ schema: 'public', table: 't', database: 'other' }).success).toBe(false);
    expect(TableRef.safeParse({ schema: 'public', table: 't', extra: 1 }).success).toBe(false);
  });

  it('does not restrict real datasources', () => {
    expect(isDatasetSourceAllowed('postgres', { schema: 'sales', table: 'orders' })).toBe(true);
  });
});
