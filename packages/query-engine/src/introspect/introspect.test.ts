import { describe, expect, it } from 'vitest';
import type { Connector, RawResult } from '../types';
import {
  DEMO_ALLOWED_TABLES,
  MAX_COLUMNS,
  MAX_TABLES,
  buildIntrospectQuery,
  buildSchemaResponse,
  introspectSchema,
} from './introspect';

const row = (s: string, t: string, kind: string, c: string, dt = 'integer', n = 'NO') => [s, t, kind, c, dt, n];

describe('demo allow-list', () => {
  it('is exactly the two demo tables', () => {
    expect(DEMO_ALLOWED_TABLES).toEqual([
      { schema: 'public', name: 'noesis_demo_customers' },
      { schema: 'public', name: 'noesis_demo_orders' },
    ]);
  });

  it('filters in the query with bound parameters only', () => {
    const q = buildIntrospectQuery({ type: 'demo', schema: 'pg_catalog' });
    expect(q.parameters).toEqual(['public', 'noesis_demo_customers', 'noesis_demo_orders']);
    expect(q.sql).toContain('c.table_schema = $1');
    expect(q.sql).toContain('c.table_name in ($2, $3)');
    expect(q.sql).not.toContain('pg_catalog');
    expect(q.sql).not.toContain('noesis_demo');
  });

  it('filters again after the query, dropping catalog and other-product tables', () => {
    const res = buildSchemaResponse('demo', [
      row('public', 'noesis_demo_orders', 'BASE TABLE', 'order_id'),
      row('pg_catalog', 'pg_authid', 'BASE TABLE', 'rolpassword', 'text'),
      row('information_schema', 'tables', 'VIEW', 'table_name', 'text'),
      row('public', 'other_product_table', 'BASE TABLE', 'secret', 'text'),
      row('other', 'noesis_demo_orders', 'BASE TABLE', 'x'),
      row('public', 'noesis_demo_customers', 'BASE TABLE', 'customer_id'),
    ]);
    expect(res.tables.map((t) => `${t.schema}.${t.name}`)).toEqual([
      'public.noesis_demo_orders',
      'public.noesis_demo_customers',
    ]);
  });

  it('end to end: a connector returning extra rows still yields only the two tables', async () => {
    const connector: Connector = {
      dialect: 'postgres',
      execute: async (): Promise<RawResult> => ({
        columns: [],
        rows: [row('pg_catalog', 'pg_class', 'BASE TABLE', 'oid'), row('public', 'noesis_demo_orders', 'BASE TABLE', 'id')],
        truncated: false,
      }),
    };
    const res = await introspectSchema(connector, { type: 'demo' });
    expect(res.tables).toHaveLength(1);
    expect(res.tables[0]?.name).toBe('noesis_demo_orders');
  });
});

describe('queries per dialect', () => {
  it('postgres excludes system schemas, with an optional bound schema', () => {
    const all = buildIntrospectQuery({ type: 'postgres' });
    expect(all.parameters).toEqual([]);
    expect(all.sql).toContain("not in ('pg_catalog', 'information_schema')");
    expect(buildIntrospectQuery({ type: 'postgres', schema: 'sales' }).parameters).toEqual(['sales']);
  });
  it('mysql binds the database', () => {
    expect(buildIntrospectQuery({ type: 'mysql', database: 'shop' }).parameters).toEqual(['shop']);
  });
  it('mssql excludes sys and uses a bound schema filter', () => {
    const q = buildIntrospectQuery({ type: 'mssql', schema: 'dbo' });
    expect(q.sql).toContain("not in ('sys', 'INFORMATION_SCHEMA')");
    expect(q.sql).toContain('s.name = @1');
    expect(q.parameters).toEqual(['dbo']);
  });
});

describe('buildSchemaResponse', () => {
  it('groups columns and normalises kind and nullability', () => {
    const res = buildSchemaResponse('postgres', [
      row('public', 'a', 'BASE TABLE', 'id', 'integer', 'NO'),
      row('public', 'a', 'BASE TABLE', 'name', 'text', 'YES'),
      row('public', 'v', 'VIEW', 'id', 'integer', 'YES'),
    ]);
    expect(res).toEqual({
      tables: [
        {
          schema: 'public',
          name: 'a',
          kind: 'table',
          columns: [
            { name: 'id', dataType: 'integer', nullable: false },
            { name: 'name', dataType: 'text', nullable: true },
          ],
        },
        { schema: 'public', name: 'v', kind: 'view', columns: [{ name: 'id', dataType: 'integer', nullable: true }] },
      ],
      truncated: false,
    });
  });
  it('maps mssql type codes and bit nullability', () => {
    const res = buildSchemaResponse('mssql', [
      ['dbo', 'T', 'U ', 'id', 'int', false],
      ['dbo', 'V1', 'V ', 'id', 'int', true],
    ]);
    expect(res.tables.map((t) => t.kind)).toEqual(['table', 'view']);
    expect(res.tables[1]?.columns[0]?.nullable).toBe(true);
  });
  it('caps columns and tables and flags truncation', () => {
    const tooManyCols = Array.from({ length: MAX_COLUMNS + 1 }, (_, i) => row('s', 't', 'BASE TABLE', `c${i}`));
    const r1 = buildSchemaResponse('postgres', tooManyCols);
    expect(r1.truncated).toBe(true);
    expect(r1.tables[0]?.columns).toHaveLength(MAX_COLUMNS);
    const tooManyTables = Array.from({ length: MAX_TABLES + 5 }, (_, i) => row('s', `t${i}`, 'BASE TABLE', 'c'));
    const r2 = buildSchemaResponse('postgres', tooManyTables);
    expect(r2.tables).toHaveLength(MAX_TABLES);
    expect(r2.truncated).toBe(true);
  });
});
