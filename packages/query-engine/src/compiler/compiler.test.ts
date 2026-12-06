import { describe, expect, it } from 'vitest';
import type { QuerySpec } from '@noesis/shared';
import type { Dialect, TenantScope } from '../types';
import { compileQuery } from './index';
import { dataset, spec } from './fixtures';

const DIALECTS: Dialect[] = ['postgres', 'mysql', 'mssql'];
const tenant: TenantScope = { kind: 'tenant', value: 'acme' };
const all: TenantScope = { kind: 'console_all' };

const shapes: Record<string, QuerySpec> = {
  every_agg: spec({
    measures: ['orders', 'customers', 'revenue', 'avg_amount', 'min_amount', 'max_amount'],
  }),
  dim_measure_sort: spec({
    dimensions: [{ field: 'region' }],
    measures: ['revenue'],
    sort: [{ field: 'revenue', dir: 'desc' }],
    limit: 10,
  }),
  dims_only: spec({ dimensions: [{ field: 'region' }, { field: 'paid' }] }),
  grain_day: spec({ dimensions: [{ field: 'order_date', grain: 'day' }], measures: ['orders'] }),
  grain_week: spec({ dimensions: [{ field: 'order_date', grain: 'week' }], measures: ['orders'] }),
  grain_month: spec({
    dimensions: [{ field: 'order_date', grain: 'month' }],
    measures: ['revenue'],
    sort: [{ field: 'order_date', dir: 'asc' }],
  }),
  grain_quarter: spec({ dimensions: [{ field: 'order_date', grain: 'quarter' }], measures: ['orders'] }),
  grain_year: spec({ dimensions: [{ field: 'order_date', grain: 'year' }], measures: ['orders'] }),
  filters_scalar: spec({
    measures: ['orders'],
    filters: [
      { field: 'region', op: 'eq', value: 'West' },
      { field: 'region', op: 'neq', value: 'East' },
      { field: 'qty', op: 'gt', value: 1 },
      { field: 'qty', op: 'gte', value: 2 },
      { field: 'qty', op: 'lt', value: 9 },
      { field: 'qty', op: 'lte', value: '8' as unknown as number },
    ],
  }),
  filters_sets: spec({
    measures: ['orders'],
    filters: [
      { field: 'region', op: 'in', values: ['A', 'B', 'C'] },
      { field: 'region', op: 'not_in', values: ['D'] },
      { field: 'order_date', op: 'between', from: '2026-01-01', to: '2026-03-31' },
      { field: 'region', op: 'is_null' },
      { field: 'region', op: 'not_null' },
      { field: 'paid', op: 'eq', value: true },
    ],
  }),
  filter_contains: spec({
    measures: ['orders'],
    filters: [{ field: 'region', op: 'contains', value: "50%_off\\[x]' or 1=1--" }],
  }),
};

describe('compileQuery snapshots', () => {
  for (const dialect of DIALECTS) {
    describe(dialect, () => {
      for (const [name, s] of Object.entries(shapes)) {
        it(`${name} (tenant)`, () => {
          const c = compileQuery({ spec: s, dataset, dialect, scope: tenant });
          expect({ sql: c.sql, parameters: c.parameters }).toMatchSnapshot();
        });
      }
      it('console_all has no tenant predicate', () => {
        const c = compileQuery({ spec: shapes.dim_measure_sort!, dataset, dialect, scope: all });
        expect({ sql: c.sql, parameters: c.parameters }).toMatchSnapshot();
        expect(c.sql).not.toContain('tenant_id');
      });
    });
  }
});

describe('tenant injection', () => {
  it.each(DIALECTS)('%s: tenant predicate is the first where, value is bound', (dialect) => {
    const c = compileQuery({ spec: shapes.filters_scalar!, dataset, dialect, scope: tenant });
    const where = c.sql.slice(c.sql.toLowerCase().indexOf(' where ') + 7);
    expect(where.startsWith('tenant_id'.padStart(0)) || /^[`"[]tenant_id[`"\]] =/.test(where)).toBe(true);
    expect(c.parameters[0]).toBe('acme');
    expect(c.sql).not.toContain('acme');
  });

  it('is ANDed with every user filter and never ORed', () => {
    const c = compileQuery({ spec: shapes.filters_sets!, dataset, dialect: 'postgres', scope: tenant });
    expect(c.sql.toLowerCase()).not.toContain(' or ');
  });

  it('rejects a tenant scope on a dataset without a tenant column', () => {
    expect(() =>
      compileQuery({
        spec: shapes.every_agg!,
        dataset: { ...dataset, tenantColumn: null, tenantColumnType: null, embeddable: false },
        dialect: 'postgres',
        scope: tenant,
      }),
    ).toThrowError('dataset_not_embeddable');
  });

  it('coerces integer tenants and rejects non-integers', () => {
    const ds = { ...dataset, tenantColumnType: 'integer' as const };
    const c = compileQuery({ spec: shapes.every_agg!, dataset: ds, dialect: 'postgres', scope: { kind: 'tenant', value: '42' } });
    expect(c.parameters[0]).toBe(42);
    expect(() =>
      compileQuery({ spec: shapes.every_agg!, dataset: ds, dialect: 'postgres', scope: { kind: 'tenant', value: '1 or 1=1' } }),
    ).toThrowError('invalid_query');
  });
});

describe('injection and validation', () => {
  it('keeps hostile values out of the SQL text', () => {
    for (const dialect of DIALECTS) {
      const evil = "' or 1=1--";
      const c = compileQuery({
        spec: spec({ measures: ['orders'], filters: [{ field: 'region', op: 'eq', value: evil }] }),
        dataset,
        dialect,
        scope: tenant,
      });
      expect(c.sql).not.toContain('1=1');
      expect(c.parameters).toContain(evil);
    }
  });

  it('escapes LIKE wildcards in the bound value', () => {
    const c = compileQuery({ spec: shapes.filter_contains!, dataset, dialect: 'postgres', scope: tenant });
    expect(c.parameters[2]).toBe("%50\\%\\_off\\\\\\[x]' or 1=1--%");
  });

  it.each(['a;drop', '"x"', 'a.b', 'é', 'x'.repeat(200)])('unknown field %j is rejected', (field) => {
    expect(() =>
      compileQuery({ spec: spec({ measures: [field] }), dataset, dialect: 'postgres', scope: tenant }),
    ).toThrowError('unknown_field');
    expect(() =>
      compileQuery({
        spec: spec({ measures: ['orders'], sort: [{ field, dir: 'asc' }] }),
        dataset,
        dialect: 'postgres',
        scope: tenant,
      }),
    ).toThrowError('unknown_field');
  });

  it('rejects grain on non-date, measure filters, and bad coercions', () => {
    const bad = (s: QuerySpec) => () => compileQuery({ spec: s, dataset, dialect: 'postgres', scope: tenant });
    expect(bad(spec({ dimensions: [{ field: 'region', grain: 'day' }] }))).toThrowError('invalid_query');
    expect(bad(spec({ measures: ['orders'], filters: [{ field: 'revenue', op: 'eq', value: 1 }] }))).toThrowError('invalid_query');
    expect(bad(spec({ measures: ['orders'], filters: [{ field: 'qty', op: 'eq', value: 'abc' }] }))).toThrowError('invalid_query');
    expect(bad(spec({ measures: ['orders'], filters: [{ field: 'order_date', op: 'eq', value: 'yesterday' }] }))).toThrowError('invalid_query');
    expect(bad(spec({ dimensions: [{ field: 'region' }], measures: ['region'] }))).toThrowError();
  });

  it('re-asserts identifiers on the dataset itself', () => {
    const evil = { ...dataset, dimensions: [{ ...dataset.dimensions[0]!, column: 'a"; drop table x;--' }] };
    expect(() =>
      compileQuery({ spec: spec({ dimensions: [{ field: 'region' }] }), dataset: evil, dialect: 'postgres', scope: tenant }),
    ).toThrowError('internal');
  });

  it('fetches limit + 1 rows', () => {
    const pg = compileQuery({ spec: shapes.dim_measure_sort!, dataset, dialect: 'postgres', scope: tenant });
    expect(pg.limit).toBe(10);
    expect(pg.parameters).toContain(11);
    const ms = compileQuery({ spec: shapes.dim_measure_sort!, dataset, dialect: 'mssql', scope: tenant });
    expect(ms.sql.toLowerCase()).toMatch(/select top\s*\(?11\)?/);
  });
});

describe('tenant dual predicate (exact bytes)', () => {
  const expected: Partial<Record<Dialect, RegExp>> = {
    postgres: /"tenant_id" = \$1 and "tenant_id"::text collate "C" = \$2/,
    mysql: /`tenant_id` = \? and cast\(`tenant_id` as binary\) = cast\(\? as binary\)/,
    mssql:
      /"tenant_id" = @1 and cast\(cast\("tenant_id" as nvarchar\(4000\)\) as varbinary\(8000\)\) = cast\(@2 as varbinary\(8000\)\)/,
  };
  it.each(DIALECTS)('%s: string tenants get both predicates, both bound', (dialect) => {
    const c = compileQuery({ spec: shapes.every_agg!, dataset, dialect, scope: tenant });
    expect(c.sql).toMatch(expected[dialect]!);
    expect(c.parameters.slice(0, 2)).toEqual(['acme', 'acme']);
    expect(c.sql).not.toContain('acme');
  });
  it.each(DIALECTS)('%s: tricky tenant strings stay bound parameters', (dialect) => {
    for (const v of ["' or 1=1 --", 'ACME ', '�cme', '%']) {
      const c = compileQuery({
        spec: shapes.every_agg!,
        dataset,
        dialect,
        scope: { kind: 'tenant', value: v },
      });
      expect(c.parameters.slice(0, 2)).toEqual([v, v]);
      expect(c.sql).not.toContain(v);
    }
  });
  it.each(['postgres', 'mssql'] as const)('%s: integer tenants never use the string byte predicate', (dialect) => {
    const i = compileQuery({
      spec: shapes.every_agg!,
      dataset: { ...dataset, tenantColumnType: 'integer' },
      dialect,
      scope: { kind: 'tenant', value: 7 },
    });
    expect(i.parameters[0]).toBe(7);
    expect(i.sql.toLowerCase()).not.toContain('binary');
    expect(i.sql).not.toContain('collate');
  });
});

describe('MySQL integer tenants (varchar column coercion guard)', () => {
  const ds = { ...dataset, tenantColumnType: 'integer' as const };
  const mk = (dialect: Dialect) =>
    compileQuery({ spec: shapes.every_agg!, dataset: ds, dialect, scope: { kind: 'tenant', value: 12 } });
  it('adds an exact string term after the indexable equality', () => {
    const c = mk('mysql');
    expect({ sql: c.sql, parameters: c.parameters }).toMatchSnapshot();
    expect(c.sql).toContain('`tenant_id` = ? and cast(`tenant_id` as binary) = cast(? as binary)');
    expect(c.parameters.slice(0, 2)).toEqual([12, 12]);
  });
  it('uuid tenants get the same exact-bytes term on MySQL', () => {
    const u = '11111111-1111-4111-8111-111111111111';
    const c = compileQuery({
      spec: shapes.every_agg!,
      dataset: { ...dataset, tenantColumnType: 'uuid' },
      dialect: 'mysql',
      scope: { kind: 'tenant', value: u },
    });
    expect(c.sql).toContain('`tenant_id` = ? and cast(`tenant_id` as binary) = cast(? as binary)');
    expect(c.parameters.slice(0, 2)).toEqual([u, u]);
  });
  it.each(['postgres', 'mssql'] as const)('%s keeps a single typed equality', (d) => {
    expect(mk(d).parameters.filter((p) => p === 12)).toHaveLength(1);
  });
});

describe('empty in / not_in lists are constant predicates, never "no filter"', () => {
  const f = (op: 'in' | 'not_in') =>
    ({ ...shapes.every_agg!, filters: [{ field: 'region', op, values: [] }] }) as unknown as QuerySpec;
  it.each(DIALECTS)('%s: in [] is 1 = 0 and not_in [] is 1 = 1', (dialect) => {
    expect(compileQuery({ spec: f('in'), dataset, dialect, scope: tenant }).sql).toContain('and 1 = 0');
    expect(compileQuery({ spec: f('not_in'), dataset, dialect, scope: tenant }).sql).toContain('and 1 = 1');
  });
});
