import { sql, type RawBuilder } from 'kysely';
import {
  ColumnName,
  FieldName,
  MAX_QUERY_LIMIT,
  TENANT_LIST_CAP,
  TableRef,
  type Dataset,
  type Dimension,
  type Filter,
  type Measure,
  type QuerySpec,
  type ResultColumn,
} from '@noesis/shared';
import { coerceTenantValue } from '../tenant';
import type { CompiledQuery, Dialect, TenantScope } from '../types';
import {
  coerceBound,
  coerceScalar,
  QueryEngineError,
  validateQuery,
} from '../validate';
import { builderFor, grainExpr, likeExpr, tenantPredicate } from './dialects';

export interface CompileInput {
  spec: QuerySpec;
  dataset: Dataset;
  dialect: Dialect;
  scope: TenantScope;
}

export interface CompiledSelect extends CompiledQuery {
  columns: ResultColumn[];
  /** The user-visible limit; the SQL itself fetches limit + 1 to detect truncation. */
  limit: number;
}

function ident(name: string): RawBuilder<unknown> {
  // Defence in depth: identifiers come only from the stored dataset, re-asserted here.
  if (!ColumnName.safeParse(name).success) throw new QueryEngineError('internal');
  return sql.id(name);
}

function alias(name: string): RawBuilder<unknown> {
  if (!FieldName.safeParse(name).success) throw new QueryEngineError('internal');
  return sql.id(name);
}

function measureExpr(m: Measure): RawBuilder<unknown> {
  if (m.agg === 'count' && m.column === null) return sql`count(*)`;
  if (m.column === null) throw new QueryEngineError('internal');
  const c = ident(m.column);
  switch (m.agg) {
    case 'count':
      return sql`count(${c})`;
    case 'count_distinct':
      return sql`count(distinct ${c})`;
    case 'sum':
      return sql`sum(${c})`;
    case 'avg':
      return sql`avg(${c})`;
    case 'min':
      return sql`min(${c})`;
    case 'max':
      return sql`max(${c})`;
  }
}

/** Escapes LIKE wildcards in the bound value (`%`, `_`, `[`, and the escape char itself). */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_[]/g, (ch) => `\\${ch}`);
}

function filterExpr(
  dialect: Dialect,
  f: Filter,
  dim: Dimension,
  i: number,
): RawBuilder<boolean> {
  const c = ident(dim.column);
  const p = `filters.${i}`;
  switch (f.op) {
    case 'eq':
      return sql<boolean>`${c} = ${coerceScalar(dim, f.value, `${p}.value`)}`;
    case 'neq':
      return sql<boolean>`${c} <> ${coerceScalar(dim, f.value, `${p}.value`)}`;
    case 'in':
    case 'not_in': {
      // An empty list is a false (in) / true (not in) predicate, never "no filter": a fixed
      // multi_select [] must restrict to nothing rather than fail open.
      if (f.values.length === 0) return f.op === 'in' ? sql<boolean>`1 = 0` : sql<boolean>`1 = 1`;
      const vals = f.values.map((v, j) => coerceScalar(dim, v, `${p}.values.${j}`));
      const list = sql.join(vals);
      return f.op === 'in' ? sql<boolean>`${c} in (${list})` : sql<boolean>`${c} not in (${list})`;
    }
    case 'gt':
      return sql<boolean>`${c} > ${coerceBound(dim, f.value, `${p}.value`)}`;
    case 'gte':
      return sql<boolean>`${c} >= ${coerceBound(dim, f.value, `${p}.value`)}`;
    case 'lt':
      return sql<boolean>`${c} < ${coerceBound(dim, f.value, `${p}.value`)}`;
    case 'lte':
      return sql<boolean>`${c} <= ${coerceBound(dim, f.value, `${p}.value`)}`;
    case 'between':
      return sql<boolean>`${c} between ${coerceBound(dim, f.from, `${p}.from`)} and ${coerceBound(dim, f.to, `${p}.to`)}`;
    case 'is_null':
      return sql<boolean>`${c} is null`;
    case 'not_null':
      return sql<boolean>`${c} is not null`;
    case 'contains':
      return likeExpr(dialect, c, `%${escapeLike(f.value)}%`);
  }
}

/**
 * Compiles a validated QuerySpec to `{sql, parameters}`. Identifiers come only from the
 * dataset allow-list; every value is a bound parameter. The tenant predicate is the first
 * WHERE whenever the scope is `tenant`.
 */
export function compileQuery(input: CompileInput): CompiledSelect {
  const { spec, dataset, dialect, scope } = input;
  validateQuery(spec, dataset);
  const source = TableRef.safeParse(dataset.source);
  if (!source.success) throw new QueryEngineError('internal');

  const dims = new Map(dataset.dimensions.map((d) => [d.name, d]));
  const measures = new Map(dataset.measures.map((m) => [m.name, m]));
  const limit = Math.min(spec.limit, MAX_QUERY_LIMIT);

  const columns: ResultColumn[] = [];
  const groupBy: RawBuilder<unknown>[] = [];
  const selects: ReturnType<RawBuilder<unknown>['as']>[] = [];

  for (const qd of spec.dimensions) {
    const d = dims.get(qd.field);
    if (!d) throw new QueryEngineError('unknown_field');
    const col = ident(d.column);
    const expr = qd.grain ? grainExpr(dialect, qd.grain, col) : col;
    selects.push(expr.as(qd.field));
    groupBy.push(expr);
    columns.push({ key: d.name, label: d.label, role: 'dimension', type: d.type });
  }
  for (const name of spec.measures) {
    const m = measures.get(name);
    if (!m) throw new QueryEngineError('unknown_field');
    selects.push(measureExpr(m).as(name));
    columns.push({ key: m.name, label: m.label, role: 'measure', type: 'measure' });
  }

  let sel = builderFor(dialect)
    .selectFrom(sql.id(source.data.schema, source.data.table).as('t'))
    .select(selects);

  // Tenant predicate first.
  if (scope.kind === 'tenant') {
    if (dataset.tenantColumn === null || dataset.tenantColumnType === null) {
      throw new QueryEngineError('dataset_not_embeddable');
    }
    const value = coerceTenantValue(dataset.tenantColumnType, scope.value);
    sel = sel.where(tenantPredicate(dialect, dataset.tenantColumnType, ident(dataset.tenantColumn), value));
  }

  spec.filters.forEach((f, i) => {
    const d = dims.get(f.field);
    if (!d) throw new QueryEngineError('unknown_field');
    sel = sel.where(filterExpr(dialect, f, d, i));
  });

  for (const g of groupBy) sel = sel.groupBy(g);
  if (spec.dimensions.length === 0 && spec.measures.length === 0) {
    throw new QueryEngineError('invalid_query');
  }

  for (const s of spec.sort) {
    sel = sel.orderBy(alias(s.field), s.dir);
  }

  sel = dialect === 'mssql' ? sel.top(limit + 1) : sel.limit(limit + 1);

  const compiled = sel.compile();
  return {
    sql: compiled.sql,
    parameters: compiled.parameters,
    columns,
    limit,
  };
}

/** `select distinct <tenant_column> ... order by 1 limit 100` for the console preview picker. */
export function compileTenantList(dataset: Dataset, dialect: Dialect): CompiledQuery {
  const source = TableRef.safeParse(dataset.source);
  if (!source.success || dataset.tenantColumn === null) {
    throw new QueryEngineError('dataset_not_embeddable');
  }
  const col = ident(dataset.tenantColumn);
  let q = builderFor(dialect)
    .selectFrom(sql.id(source.data.schema, source.data.table).as('t'))
    .select(col.as('tenant'))
    .distinct()
    .orderBy(sql.id('tenant'));
  q = dialect === 'mssql' ? q.top(TENANT_LIST_CAP) : q.limit(TENANT_LIST_CAP);
  const c = q.compile();
  return { sql: c.sql, parameters: c.parameters };
}
