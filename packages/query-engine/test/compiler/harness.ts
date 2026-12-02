import { describe, expect, it } from 'vitest';
import {
  MAX_QUERY_LIMIT,
  QuerySpec,
  type Dataset,
  type Filter,
  type QuerySpec as QuerySpecT,
} from '@noesis/shared';
import { compileQuery, compileTenantList, TENANT_LIST_CAP } from '../../src/compiler';
import { dataset, spec } from '../../src/compiler/fixtures';
import type { Dialect, TenantScope } from '../../src/types';
import { QueryEngineError } from '../../src/validate';

export { dataset, spec };

const tenant: TenantScope = { kind: 'tenant', value: 'acme' };
const all: TenantScope = { kind: 'console_all' };

export interface DialectFacts {
  dialect: Dialect;
  /** Quote an identifier the way the dialect does. */
  q: (name: string) => string;
  /** Placeholder for the n-th (1-based) parameter. */
  ph: (n: number) => string;
  /** Substring each grain must produce. */
  grain: Record<'day' | 'week' | 'month' | 'quarter' | 'year', string>;
  like: string;
  limitPattern: (n: number) => RegExp;
  /** True when limit/top is a bound parameter (mssql inlines TOP as a validated integer literal). */
  limitIsParam: boolean;
}

export function run(
  dialect: Dialect,
  s: QuerySpecT,
  scope: TenantScope = tenant,
  ds: Dataset = dataset,
) {
  return compileQuery({ spec: s, dataset: ds, dialect, scope });
}

export function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof QueryEngineError) return e.code;
    return `non-engine-error:${String(e)}`;
  }
  return 'no-throw';
}

/** Hostile strings: quotes, comments, unicode, backslashes, delimiters, semicolons, NUL. */
export const HOSTILE: readonly string[] = [
  "' or 1=1--",
  "'; drop table noesis_demo_orders;--",
  '" or ""="',
  '`; drop table x;`',
  'a]; drop table x;--',
  '[x]',
  '\\',
  "\\'; select 1;--",
  "\\\\'",
  '/* c */ or 1=1',
  '-- trailing',
  ';',
  'x\u0000y',
  '‮\u0000é ü 日本語 😀',
  '＇ or 1=1 ；',
  "O'Brien",
  '%',
  '_',
  '$1',
  '@p1',
  '?',
  "'".repeat(500),
  'a'.repeat(10_000),
];

const short = (s: string): string => (s.length > 30 ? `${s.slice(0, 12)}...(${s.length})` : s);

export function suite(f: DialectFacts): void {
  const { dialect } = f;

  describe(`compiler (${dialect})`, () => {
    describe('select shapes', () => {
      it('every aggregate, with quoted identifiers and aliases', () => {
        const names = ['orders', 'customers', 'revenue', 'avg_amount', 'min_amount', 'max_amount'];
        const c = run(dialect, spec({ measures: names }));
        expect(c.sql).toContain('count(*)');
        expect(c.sql).toContain(`count(distinct ${f.q('customer_id')})`);
        expect(c.sql).toContain(`sum(${f.q('amount_inr')})`);
        expect(c.sql).toContain(`avg(${f.q('amount_inr')})`);
        expect(c.sql).toContain(`min(${f.q('amount_inr')})`);
        expect(c.sql).toContain(`max(${f.q('amount_inr')})`);
        for (const m of names) expect(c.sql).toContain(`as ${f.q(m)}`);
        expect(c.columns.map((x) => [x.key, x.role])).toEqual(names.map((n) => [n, 'measure']));
      });

      it('source is a quoted schema.table', () => {
        const c = run(dialect, spec({ measures: ['orders'] }));
        expect(c.sql).toContain(`from ${f.q('public')}.${f.q('noesis_demo_orders')} as ${f.q('t')}`);
      });

      it('dimension + measure groups by the dimension column', () => {
        const c = run(dialect, spec({ dimensions: [{ field: 'region' }], measures: ['revenue'] }));
        expect(c.sql).toContain(`group by ${f.q('region')}`);
        expect(c.columns.map((x) => x.role)).toEqual(['dimension', 'measure']);
      });

      it('dimension-only query groups (distinct values)', () => {
        const c = run(dialect, spec({ dimensions: [{ field: 'region' }, { field: 'paid' }] }));
        expect(c.sql).toContain(`group by ${f.q('region')}, ${f.q('is_paid')}`);
      });

      it('maps field names to physical columns and aliases back to field names', () => {
        const c = run(dialect, spec({ dimensions: [{ field: 'qty' }] }));
        expect(c.sql).toContain(`${f.q('quantity')} as ${f.q('qty')}`);
      });

      it.each(['day', 'week', 'month', 'quarter', 'year'] as const)('grain %s', (g) => {
        const c = run(dialect, spec({ dimensions: [{ field: 'order_date', grain: g }], measures: ['orders'] }));
        expect(c.sql).toContain(f.grain[g]);
        // The grain literal is static template text, never a parameter.
        expect(c.parameters).not.toContain(g);
        // The SELECT and GROUP BY expressions are identical.
        const occurrences = c.sql.split(f.grain[g]).length - 1;
        expect(occurrences).toBeGreaterThanOrEqual(2);
      });

      it('three dimensions, six measures', () => {
        const c = run(
          dialect,
          spec({
            dimensions: [{ field: 'region' }, { field: 'order_date', grain: 'month' }, { field: 'paid' }],
            measures: ['orders', 'customers', 'revenue', 'avg_amount', 'min_amount', 'max_amount'],
          }),
        );
        expect(c.columns).toHaveLength(9);
      });
    });

    describe('filters', () => {
      const where = (flt: Filter, scope: TenantScope = tenant) =>
        run(dialect, spec({ measures: ['orders'], filters: [flt] }), scope);

      it.each([
        ['eq', '='],
        ['neq', '<>'],
      ] as const)('%s', (op, sym) => {
        const c = where({ field: 'region', op, value: 'West' });
        expect(c.sql).toContain(`${f.q('region')} ${sym} ${f.ph(2)}`);
        expect(c.parameters).toEqual(f.limitIsParam ? ['acme', 'West', 501] : ['acme', 'West']);
      });

      it.each([
        ['in', 'in'],
        ['not_in', 'not in'],
      ] as const)('%s binds each value', (op, kw) => {
        const c = where({ field: 'region', op, values: ['A', 'B', 'C'] });
        expect(c.sql).toContain(`${f.q('region')} ${kw} (${f.ph(2)}, ${f.ph(3)}, ${f.ph(4)})`);
        expect(c.parameters.slice(0, 4)).toEqual(['acme', 'A', 'B', 'C']);
      });

      it.each([
        ['gt', '>'],
        ['gte', '>='],
        ['lt', '<'],
        ['lte', '<='],
      ] as const)('%s on a number and a date', (op, sym) => {
        const n = where({ field: 'qty', op, value: 5 });
        expect(n.sql).toContain(`${f.q('quantity')} ${sym} ${f.ph(2)}`);
        expect(n.parameters[1]).toBe(5);
        const d = where({ field: 'order_date', op, value: '2026-01-01' });
        expect(d.sql).toContain(`${f.q('order_date')} ${sym} ${f.ph(2)}`);
        expect(d.parameters[1]).toBe('2026-01-01');
      });

      it('between binds both bounds', () => {
        const c = where({ field: 'order_date', op: 'between', from: '2026-01-01', to: '2026-03-31' });
        expect(c.sql).toContain(`${f.q('order_date')} between ${f.ph(2)} and ${f.ph(3)}`);
        expect(c.parameters.slice(0, 3)).toEqual(['acme', '2026-01-01', '2026-03-31']);
      });

      it('is_null / not_null take no parameter', () => {
        expect(where({ field: 'region', op: 'is_null' }).sql).toContain(`${f.q('region')} is null`);
        expect(where({ field: 'region', op: 'not_null' }).sql).toContain(`${f.q('region')} is not null`);
        expect(where({ field: 'region', op: 'is_null' }).parameters).toEqual(f.limitIsParam ? ['acme', 501] : ['acme']);
      });

      it('contains escapes wildcards and uses the dialect LIKE form', () => {
        const c = where({ field: 'region', op: 'contains', value: '50%_[x]\\' });
        expect(c.sql).toContain(f.like);
        expect(c.parameters[1]).toBe('%50\\%\\_\\[x]\\\\%');
      });

      it('coerces numeric strings and boolean strings for typed dimensions', () => {
        const c = run(
          dialect,
          spec({
            measures: ['orders'],
            filters: [
              { field: 'qty', op: 'eq', value: '7' },
              { field: 'paid', op: 'eq', value: 'true' },
            ],
          }),
        );
        expect(c.parameters.slice(1, 3)).toEqual([7, true]);
      });

      it('multiple filters are ANDed after the tenant predicate and never ORed', () => {
        const c = run(
          dialect,
          spec({
            measures: ['orders'],
            filters: [
              { field: 'region', op: 'eq', value: 'A' },
              { field: 'qty', op: 'gt', value: 1 },
            ],
          }),
        );
        const w = c.sql.slice(c.sql.toLowerCase().indexOf(' where ') + 7);
        expect(w.startsWith(`${f.q('tenant_id')} = ${f.ph(1)} and `)).toBe(true);
        expect(c.sql.toLowerCase()).not.toMatch(/\bor\b/);
      });
    });

    describe('sort, limit, tenant scope', () => {
      it('sort asc and desc on a dimension and a measure alias', () => {
        const c = run(
          dialect,
          spec({
            dimensions: [{ field: 'region' }],
            measures: ['revenue'],
            sort: [
              { field: 'revenue', dir: 'desc' },
              { field: 'region', dir: 'asc' },
            ],
          }),
        );
        expect(c.sql).toContain(`order by ${f.q('revenue')} desc, ${f.q('region')} asc`);
      });

      it('fetches limit + 1 as limit/top', () => {
        const c = run(dialect, spec({ measures: ['orders'], limit: 10 }));
        expect(c.limit).toBe(10);
        expect(c.sql.toLowerCase()).toMatch(f.limitPattern(11));
        if (f.limitIsParam) expect(c.parameters).toContain(11);
        else expect(c.parameters).not.toContain(11);
      });

      it('caps the limit at MAX_QUERY_LIMIT even if a caller bypasses the schema', () => {
        const c = run(dialect, { ...spec({ measures: ['orders'] }), limit: 10 ** 9 });
        expect(c.limit).toBe(MAX_QUERY_LIMIT);
        expect(c.sql.toLowerCase()).toMatch(f.limitPattern(MAX_QUERY_LIMIT + 1));
        if (f.limitIsParam) expect(c.parameters).toContain(MAX_QUERY_LIMIT + 1);
      });

      it('tenant scope: first predicate, bound, value not in SQL text', () => {
        const c = run(dialect, spec({ measures: ['orders'] }), { kind: 'tenant', value: 'acme-secret-tenant' });
        expect(c.sql).toContain(`where ${f.q('tenant_id')} = ${f.ph(1)}`);
        expect(c.parameters[0]).toBe('acme-secret-tenant');
        expect(c.sql).not.toContain('acme-secret-tenant');
      });

      it('tenant predicate present for every select shape when scope is tenant', () => {
        const shapes: QuerySpecT[] = [
          spec({ measures: ['orders'] }),
          spec({ dimensions: [{ field: 'region' }] }),
          spec({ dimensions: [{ field: 'order_date', grain: 'day' }], measures: ['revenue'] }),
          spec({ measures: ['orders'], filters: [{ field: 'region', op: 'is_null' }] }),
          spec({ measures: ['orders'], filters: [{ field: 'region', op: 'in', values: ['a'] }] }),
        ];
        for (const s of shapes) {
          const c = run(dialect, s);
          expect(c.sql).toContain(`${f.q('tenant_id')} = ${f.ph(1)}`);
          expect(c.parameters[0]).toBe('acme');
        }
      });

      it('console_all has no tenant predicate and no tenant parameter', () => {
        const c = run(dialect, spec({ measures: ['orders'] }), all);
        expect(c.sql).not.toContain('tenant_id');
        expect(c.parameters).toEqual(f.limitIsParam ? [501] : []);
      });

      it('tenant scope on a non-embeddable dataset throws, console_all still compiles', () => {
        const ds = { ...dataset, tenantColumn: null, tenantColumnType: null, embeddable: false };
        expect(codeOf(() => run(dialect, spec({ measures: ['orders'] }), tenant, ds))).toBe(
          'dataset_not_embeddable',
        );
        expect(() => run(dialect, spec({ measures: ['orders'] }), all, ds)).not.toThrow();
      });

      it('integer and uuid tenant columns are coerced', () => {
        const int = { ...dataset, tenantColumnType: 'integer' as const };
        const i = run(dialect, spec({ measures: ['orders'] }), { kind: 'tenant', value: '42' }, int);
        expect(i.parameters[0]).toBe(42);
        const uuid = { ...dataset, tenantColumnType: 'uuid' as const };
        const u = '11111111-1111-4111-8111-111111111111';
        const r = run(dialect, spec({ measures: ['orders'] }), { kind: 'tenant', value: u }, uuid);
        expect(r.parameters[0]).toBe(u);
      });

      it('compileTenantList: distinct tenant column, capped, numeric-only parameters', () => {
        const c = compileTenantList(dataset, dialect);
        expect(c.sql.toLowerCase()).toContain('distinct');
        expect(c.sql).toContain(f.q('tenant_id'));
        expect(c.sql.toLowerCase()).toMatch(f.limitPattern(TENANT_LIST_CAP));
        expect(c.parameters.every((p) => typeof p === 'number')).toBe(true);
      });

      it('compileTenantList refuses datasets without a tenant column', () => {
        const ds = { ...dataset, tenantColumn: null, tenantColumnType: null };
        expect(codeOf(() => compileTenantList(ds, dialect))).toBe('dataset_not_embeddable');
      });
    });

    describe('injection: values are bound, never spliced', () => {
      const filterMakers: ((v: string) => Filter)[] = [
        (v) => ({ field: 'region', op: 'eq', value: v }),
        (v) => ({ field: 'region', op: 'neq', value: v }),
        (v) => ({ field: 'region', op: 'in', values: [v, v] }),
        (v) => ({ field: 'region', op: 'not_in', values: [v] }),
      ];

      it.each(HOSTILE.map((h) => [short(h), h] as const))('hostile value %j in eq/neq/in/not_in', (_l, h) => {
        for (const mk of filterMakers) {
          const benign = run(dialect, spec({ measures: ['orders'], filters: [mk('x')] }));
          const c = run(dialect, spec({ measures: ['orders'], filters: [mk(h)] }));
          // The SQL text is identical to the benign one; only the parameters differ.
          expect(c.sql).toBe(benign.sql);
          expect(c.parameters).toContain(h);
          expect(c.parameters.length).toBe(benign.parameters.length);
        }
      });

      it.each(HOSTILE.map((h) => [short(h), h] as const))('hostile value %j in contains is escaped and bound', (_l, h) => {
        const mk = (v: string) => spec({ measures: ['orders'], filters: [{ field: 'region', op: 'contains', value: v }] });
        const c = run(dialect, mk(h));
        expect(c.sql).toBe(run(dialect, mk('x')).sql);
        const bound = c.parameters[1] as string;
        expect(bound.startsWith('%') && bound.endsWith('%')).toBe(true);
        // After removing the escape characters the original value is intact.
        expect(bound.slice(1, -1).replace(/\\([\\%_[])/g, '$1')).toBe(h);
      });

      it('hostile values for date, number and boolean dimensions are rejected, not bound', () => {
        for (const h of HOSTILE) {
          const bad = (flt: Filter) => codeOf(() => run(dialect, spec({ measures: ['orders'], filters: [flt] })));
          expect(bad({ field: 'order_date', op: 'eq', value: h })).toBe('invalid_query');
          expect(bad({ field: 'qty', op: 'eq', value: h })).toBe('invalid_query');
          expect(bad({ field: 'paid', op: 'eq', value: h })).toBe('invalid_query');
          expect(bad({ field: 'order_date', op: 'between', from: h, to: '2026-01-01' })).toBe('invalid_query');
          expect(bad({ field: 'qty', op: 'gt', value: h })).toBe('invalid_query');
        }
      });

      it('hostile string tenant values are bound', () => {
        const benign = run(dialect, spec({ measures: ['orders'] })).sql;
        for (const h of HOSTILE) {
          const c = run(dialect, spec({ measures: ['orders'] }), { kind: 'tenant', value: h });
          expect(c.parameters[0]).toBe(h);
          expect(c.sql).toBe(benign);
        }
      });

      it('hostile tenant values are rejected for integer and uuid tenant columns', () => {
        for (const type of ['integer', 'uuid'] as const) {
          const ds = { ...dataset, tenantColumnType: type };
          for (const h of HOSTILE) {
            const code = codeOf(() => run(dialect, spec({ measures: ['orders'] }), { kind: 'tenant', value: h }, ds));
            expect(code).toBe('invalid_query');
          }
        }
      });

      it('compiled SQL never contains statement terminators, comments or NUL', () => {
        for (const h of HOSTILE) {
          const c = run(
            dialect,
            spec({ measures: ['orders'], filters: [{ field: 'region', op: 'eq', value: h }] }),
            { kind: 'tenant', value: h },
          );
          expect(c.sql).not.toMatch(/;|--|\/\*|\u0000/);
        }
      });
    });

    describe('injection: field names and identifiers', () => {
      const FIELDS = [
        'a;drop',
        '"x"',
        '`x`',
        '[x]',
        'a]; drop table x;--',
        'a.b',
        'a b',
        "a'b",
        'a\\b',
        'a--b',
        'a/*b*/',
        '',
        'é',
        '日本',
        'region\u0000',
        'REGION',
        'x'.repeat(200),
        '1region',
        '*',
        '__proto__',
        'constructor',
      ];

      it.each(FIELDS.map((x) => [short(x), x] as const))(
        'field %j is rejected as unknown_field everywhere it can appear',
        (_l, field) => {
          const bad = (s: QuerySpecT) => codeOf(() => run(dialect, s));
          expect(bad(spec({ measures: [field] }))).toBe('unknown_field');
          expect(bad(spec({ dimensions: [{ field }] }))).toBe('unknown_field');
          expect(bad(spec({ measures: ['orders'], sort: [{ field, dir: 'asc' }] }))).toBe('unknown_field');
          expect(bad(spec({ measures: ['orders'], filters: [{ field, op: 'is_null' }] }))).toBe('unknown_field');
          expect(bad(spec({ measures: ['orders'], filters: [{ field, op: 'eq', value: 'x' }] }))).toBe('unknown_field');
          expect(bad(spec({ measures: ['orders'], filters: [{ field, op: 'in', values: ['x'] }] }))).toBe('unknown_field');
        },
      );

      it('physical column names are not usable as field names (field != column)', () => {
        expect(codeOf(() => run(dialect, spec({ dimensions: [{ field: 'quantity' }] })))).toBe('unknown_field');
        const flt: Filter = { field: 'tenant_id', op: 'eq', value: 'globex' };
        expect(codeOf(() => run(dialect, spec({ measures: ['orders'], filters: [flt] })))).toBe('unknown_field');
      });

      it('sorting by an unselected field is rejected', () => {
        expect(codeOf(() => run(dialect, spec({ measures: ['orders'], sort: [{ field: 'revenue', dir: 'asc' }] })))).toBe('invalid_query');
      });

      it('an invalid grain (bypassing the schema) never reaches the SQL', () => {
        const badGrain = spec({
          dimensions: [{ field: 'order_date', grain: "day'); drop table x;--" as never }],
          measures: ['orders'],
        });
        expect(() => run(dialect, badGrain)).toThrow();
      });

      it('an invalid sort direction (bypassing the schema) is not spliced into the SQL', () => {
        const badDir = spec({ measures: ['orders'], sort: [{ field: 'orders', dir: 'asc; drop table x' as never }] });
        let text: string | null = null;
        try {
          text = run(dialect, badDir).sql;
        } catch {
          text = null;
        }
        if (text !== null) expect(text).not.toMatch(/drop/i);
      });

      it('the same field twice is rejected', () => {
        expect(codeOf(() => run(dialect, spec({ dimensions: [{ field: 'region' }, { field: 'region' }] })))).toBe('invalid_query');
        expect(codeOf(() => run(dialect, spec({ measures: ['orders', 'orders'] })))).toBe('invalid_query');
      });

      it('an empty selection is rejected', () => {
        expect(codeOf(() => run(dialect, spec({})))).toBe('invalid_query');
      });

      const HOSTILE_IDENTS = [
        'a"; drop table x;--',
        'a`; drop table x;--',
        'a]; drop table x;--',
        'a;b',
        "a'b",
        'a\\b',
        'a b',
        'a.b',
        'a--',
        'a/*',
        'é',
        'x'.repeat(129),
        '',
        '1a',
        'a\u0000',
      ];

      it.each(HOSTILE_IDENTS.map((x) => [JSON.stringify(x).slice(0, 40), x] as const))(
        'stored identifier %s is re-rejected at compile time (internal)',
        (_l, ident) => {
          const dim = { ...dataset, dimensions: [{ ...dataset.dimensions[0]!, column: ident }] };
          expect(codeOf(() => run(dialect, spec({ dimensions: [{ field: 'region' }] }), tenant, dim))).toBe('internal');
          const meas = { ...dataset, measures: [{ ...dataset.measures[2]!, column: ident }] };
          expect(codeOf(() => run(dialect, spec({ measures: ['revenue'] }), tenant, meas))).toBe('internal');
          const ten = { ...dataset, tenantColumn: ident };
          expect(codeOf(() => run(dialect, spec({ measures: ['orders'] }), tenant, ten))).toBe('internal');
          const src = { ...dataset, source: { schema: ident, table: 'noesis_demo_orders' } };
          expect(codeOf(() => run(dialect, spec({ measures: ['orders'] }), tenant, src))).toBe('internal');
          const tbl = { ...dataset, source: { schema: 'public', table: ident } };
          expect(codeOf(() => run(dialect, spec({ measures: ['orders'] }), tenant, tbl))).toBe('internal');
          expect(codeOf(() => compileTenantList(tbl, dialect))).toBe('dataset_not_embeddable');
          expect(codeOf(() => compileTenantList(ten, dialect))).toBe('internal');
        },
      );

      it('a dataset whose own field name (alias) is hostile never compiles', () => {
        const ds = { ...dataset, dimensions: [{ ...dataset.dimensions[0]!, name: 'a"; drop' }] };
        const run1 = (name: string) => {
          const d = { ...dataset, dimensions: [{ ...dataset.dimensions[0]!, name }] };
          return codeOf(() => run(dialect, spec({ dimensions: [{ field: name }] }), tenant, d));
        };
        // Either rejected, or (current behaviour) compiled with the alias escaped by the builder.
        const open = f.q('')[0]!;
        for (const name of ['a"; drop', 'a`; drop', 'a]; drop', 'a[; drop']) {
          const code = run1(name);
          if (code === 'no-throw') {
            const d = { ...dataset, dimensions: [{ ...dataset.dimensions[0]!, name }] };
            const sqlText = run(dialect, spec({ dimensions: [{ field: name }] }), tenant, d).sql;
            const quoted = f.q(name.replaceAll(open, open + open));
            const benign = run(dialect, spec({ dimensions: [{ field: 'x' }] }), tenant, {
              ...dataset,
              dimensions: [{ ...dataset.dimensions[0]!, name: 'x' }],
            }).sql;
            expect(sqlText.replace(quoted, f.q('x'))).toBe(benign);
          } else {
            expect(['internal', 'unknown_field', 'invalid_query']).toContain(code);
          }
        }
      });
    });

    describe('schema-level rejection (QuerySpec is strict)', () => {
      const base = { datasetId: dataset.id, measures: ['orders'] };

      it('accepts a normal spec and applies defaults', () => {
        const r = QuerySpec.safeParse(base);
        expect(r.success).toBe(true);
        if (r.success) expect(r.data.limit).toBe(500);
      });

      it.each([
        ['tenant key', { ...base, tenant: 'globex' }],
        ['tenantId key', { ...base, tenantId: 'globex' }],
        ['tenant_id key', { ...base, tenant_id: 'globex' }],
        ['sql key', { ...base, sql: 'select 1' }],
        ['where key', { ...base, where: '1=1' }],
        ['limit too big', { ...base, limit: 5001 }],
        ['limit zero', { ...base, limit: 0 }],
        ['limit fractional', { ...base, limit: 1.5 }],
        ['hostile measure', { ...base, measures: ['a;drop'] }],
        ['hostile dimension', { ...base, dimensions: [{ field: '"x"' }] }],
        ['unicode measure', { ...base, measures: ['é'] }],
        ['200-char measure', { ...base, measures: ['x'.repeat(200)] }],
        ['bad grain', { ...base, dimensions: [{ field: 'order_date', grain: 'hour' }] }],
        ['extra dimension key', { ...base, dimensions: [{ field: 'region', raw: '1' }] }],
        ['bad op', { ...base, filters: [{ field: 'region', op: 'like', value: 'x' }] }],
        ['bad sort dir', { ...base, sort: [{ field: 'orders', dir: 'asc; drop' }] }],
        ['filter extra key', { ...base, filters: [{ field: 'region', op: 'eq', value: 'x', raw: 1 }] }],
        ['object filter value', { ...base, filters: [{ field: 'region', op: 'eq', value: { $ne: 1 } }] }],
        ['value over 500 chars', { ...base, filters: [{ field: 'region', op: 'eq', value: 'x'.repeat(501) }] }],
        ['contains over 200 chars', { ...base, filters: [{ field: 'region', op: 'contains', value: 'x'.repeat(201) }] }],
        ['NaN number', { ...base, filters: [{ field: 'qty', op: 'eq', value: Number.NaN }] }],
        ['Infinity number', { ...base, filters: [{ field: 'qty', op: 'gt', value: Number.POSITIVE_INFINITY }] }],
        ['11 filters', { ...base, filters: Array.from({ length: 11 }, () => ({ field: 'region', op: 'is_null' })) }],
        ['empty in list', { ...base, filters: [{ field: 'region', op: 'in', values: [] }] }],
        ['101 in values', { ...base, filters: [{ field: 'region', op: 'in', values: Array.from({ length: 101 }, () => 'a') }] }],
        ['4 dimensions', { ...base, dimensions: ['a', 'b', 'c', 'd'].map((field) => ({ field })) }],
        ['non-uuid datasetId', { ...base, datasetId: "x'; drop table y;--" }],
        ['empty selection', { datasetId: dataset.id }],
      ])('rejects %s', (_n, input) => {
        expect(QuerySpec.safeParse(input).success).toBe(false);
      });
    });
  });
}
