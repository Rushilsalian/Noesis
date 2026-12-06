import {
  DefaultQueryCompiler,
  DummyDriver,
  Kysely,
  MssqlAdapter,
  MssqlIntrospector,
  MssqlQueryCompiler,
  MysqlAdapter,
  MysqlIntrospector,
  MysqlQueryCompiler,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  sql,
  type RawBuilder,
} from 'kysely';

class BigQueryQueryCompiler extends PostgresQueryCompiler {
  protected override getLeftIdentifierWrapper(): string {
    return '`';
  }
  protected override getRightIdentifierWrapper(): string {
    return '`';
  }
  protected override sanitizeIdentifier(identifier: string): string {
    return identifier.replace(/`/g, '\\`');
  }
  protected override getCurrentParameterPlaceholder(): string {
    return `@p${this.numParameters - 1}`;
  }
}

class SnowflakeQueryCompiler extends PostgresQueryCompiler {
  protected override getCurrentParameterPlaceholder(): string {
    return `:${this.numParameters}`;
  }
}

class ClickHouseQueryCompiler extends PostgresQueryCompiler {
  protected override appendValue(parameter: unknown): void {
    this.addParameter(parameter);
    const idx = this.numParameters - 1;
    const typeName =
      typeof parameter === 'number'
        ? Number.isInteger(parameter)
          ? 'Int64'
          : 'Float64'
        : typeof parameter === 'boolean'
          ? 'Bool'
          : 'String';
    this.append(`{p${idx}:${typeName}}`);
  }
}

void DefaultQueryCompiler;
import type { Grain } from '@noesis/shared';
import type { Dialect } from '../types';

/** Kysely is a SQL builder only: dummy driver, nothing is ever executed through it. */
export type BuilderDb = Kysely<Record<string, Record<string, unknown>>>;

const cache = new Map<Dialect, BuilderDb>();

export function builderFor(dialect: Dialect): BuilderDb {
  const hit = cache.get(dialect);
  if (hit) return hit;
  let db: BuilderDb;
  switch (dialect) {
    case 'postgres':
      db = new Kysely({
        dialect: {
          createAdapter: () => new PostgresAdapter(),
          createDriver: () => new DummyDriver(),
          createIntrospector: (k) => new PostgresIntrospector(k),
          createQueryCompiler: () => new PostgresQueryCompiler(),
        },
      });
      break;
    case 'mysql':
      db = new Kysely({
        dialect: {
          createAdapter: () => new MysqlAdapter(),
          createDriver: () => new DummyDriver(),
          createIntrospector: (k) => new MysqlIntrospector(k),
          createQueryCompiler: () => new MysqlQueryCompiler(),
        },
      });
      break;
    case 'mssql':
      db = new Kysely({
        dialect: {
          createAdapter: () => new MssqlAdapter(),
          createDriver: () => new DummyDriver(),
          createIntrospector: (k) => new MssqlIntrospector(k),
          createQueryCompiler: () => new MssqlQueryCompiler(),
        },
      });
      break;
    case 'bigquery':
      db = new Kysely({
        dialect: {
          createAdapter: () => new PostgresAdapter(),
          createDriver: () => new DummyDriver(),
          createIntrospector: (k) => new PostgresIntrospector(k),
          createQueryCompiler: () => new BigQueryQueryCompiler(),
        },
      });
      break;
    case 'snowflake':
      db = new Kysely({
        dialect: {
          createAdapter: () => new PostgresAdapter(),
          createDriver: () => new DummyDriver(),
          createIntrospector: (k) => new PostgresIntrospector(k),
          createQueryCompiler: () => new SnowflakeQueryCompiler(),
        },
      });
      break;
    case 'clickhouse':
      db = new Kysely({
        dialect: {
          createAdapter: () => new PostgresAdapter(),
          createDriver: () => new DummyDriver(),
          createIntrospector: (k) => new PostgresIntrospector(k),
          createQueryCompiler: () => new ClickHouseQueryCompiler(),
        },
      });
      break;
  }
  cache.set(dialect, db);
  return db;
}

/**
 * Fixed per-dialect grain templates (UTC, ISO weeks starting Monday). The grain literal is
 * part of the static template text, never a bound value, so the SELECT and GROUP BY
 * expressions are identical. `c` is an identifier already validated against the allow-list.
 */
export function grainExpr(dialect: Dialect, grain: Grain, c: RawBuilder<unknown>): RawBuilder<unknown> {
  switch (dialect) {
    case 'postgres':
      switch (grain) {
        case 'day':
          return sql`date_trunc('day', ${c}::timestamp)`;
        case 'week':
          return sql`date_trunc('week', ${c}::timestamp)`;
        case 'month':
          return sql`date_trunc('month', ${c}::timestamp)`;
        case 'quarter':
          return sql`date_trunc('quarter', ${c}::timestamp)`;
        case 'year':
          return sql`date_trunc('year', ${c}::timestamp)`;
      }
      break;
    case 'mysql':
      switch (grain) {
        case 'day':
          return sql`DATE(${c})`;
        case 'week':
          return sql`DATE_SUB(DATE(${c}), INTERVAL WEEKDAY(${c}) DAY)`;
        case 'month':
          return sql`DATE_ADD(MAKEDATE(YEAR(${c}), 1), INTERVAL (MONTH(${c}) - 1) MONTH)`;
        case 'quarter':
          return sql`DATE_ADD(MAKEDATE(YEAR(${c}), 1), INTERVAL (QUARTER(${c}) - 1) * 3 MONTH)`;
        case 'year':
          return sql`MAKEDATE(YEAR(${c}), 1)`;
      }
      break;
    case 'mssql':
      switch (grain) {
        case 'day':
          return sql`CAST(${c} AS date)`;
        case 'week':
          return sql`DATEADD(day, -((DATEPART(weekday, ${c}) + @@DATEFIRST - 2) % 7), CAST(${c} AS date))`;
        case 'month':
          return sql`DATEFROMPARTS(YEAR(${c}), MONTH(${c}), 1)`;
        case 'quarter':
          return sql`DATEFROMPARTS(YEAR(${c}), (DATEPART(quarter, ${c}) - 1) * 3 + 1, 1)`;
        case 'year':
          return sql`DATEFROMPARTS(YEAR(${c}), 1, 1)`;
      }
      break;
    case 'bigquery':
      switch (grain) {
        case 'day':
          return sql`DATE_TRUNC(CAST(${c} AS TIMESTAMP), DAY)`;
        case 'week':
          return sql`DATE_TRUNC(CAST(${c} AS TIMESTAMP), WEEK(MONDAY))`;
        case 'month':
          return sql`DATE_TRUNC(CAST(${c} AS TIMESTAMP), MONTH)`;
        case 'quarter':
          return sql`DATE_TRUNC(CAST(${c} AS TIMESTAMP), QUARTER)`;
        case 'year':
          return sql`DATE_TRUNC(CAST(${c} AS TIMESTAMP), YEAR)`;
      }
      break;
    case 'snowflake':
      switch (grain) {
        case 'day':
          return sql`DATE_TRUNC('day', CAST(${c} AS TIMESTAMP))`;
        case 'week':
          return sql`DATE_TRUNC('week', CAST(${c} AS TIMESTAMP))`;
        case 'month':
          return sql`DATE_TRUNC('month', CAST(${c} AS TIMESTAMP))`;
        case 'quarter':
          return sql`DATE_TRUNC('quarter', CAST(${c} AS TIMESTAMP))`;
        case 'year':
          return sql`DATE_TRUNC('year', CAST(${c} AS TIMESTAMP))`;
      }
      break;
    case 'clickhouse':
      switch (grain) {
        case 'day':
          return sql`toStartOfDay(toDateTime(${c}))`;
        case 'week':
          return sql`toMonday(toDateTime(${c}))`;
        case 'month':
          return sql`toStartOfMonth(toDateTime(${c}))`;
        case 'quarter':
          return sql`toStartOfQuarter(toDateTime(${c}))`;
        case 'year':
          return sql`toStartOfYear(toDateTime(${c}))`;
      }
      break;
  }
  throw new Error('unreachable');
}

/**
 * Case-insensitive contains on every dialect: pg `ilike`; mysql and mssql
 * `lower(col) like lower(?)` (no COLLATE, so the bound value stays a plain parameter).
 * MySQL needs the backslash doubled in the ESCAPE literal.
 */
export function likeExpr(dialect: Dialect, c: RawBuilder<unknown>, pattern: string): RawBuilder<boolean> {
  switch (dialect) {
    case 'postgres':
      return sql<boolean>`${c} ilike ${pattern} escape '\\'`;
    case 'mysql':
      return sql<boolean>`lower(${c}) like lower(${pattern}) escape '\\\\'`;
    case 'mssql':
      return sql<boolean>`lower(${c}) like lower(${pattern}) escape '\\'`;
    case 'bigquery':
      return sql<boolean>`lower(cast(${c} as string)) like lower(${pattern})`;
    case 'snowflake':
      return sql<boolean>`${c} ilike ${pattern} escape '\\'`;
    case 'clickhouse':
      return sql<boolean>`ilike(toString(${c}), ${pattern})`;
  }
}

/**
 * Tenant equality. Integer and uuid tenants use a plain bound equality. String tenants use a
 * dual predicate: the first term is index-friendly, the second compares exact bytes so that
 * case-insensitive / PAD SPACE / accent-insensitive collations cannot match another tenant
 * (`'acme' = 'ACME '`). Fixed templates only; `c` is a validated identifier and the value is
 * always a bound parameter. A charset mismatch makes the byte comparison false (fail closed).
 */
export function tenantPredicate(
  dialect: Dialect,
  type: 'string' | 'integer' | 'uuid',
  c: RawBuilder<unknown>,
  value: string | number,
): RawBuilder<boolean> {
  if ((type === 'integer' || type === 'uuid') && dialect === 'mysql') {
    // MySQL compares a varchar column to an integer numerically ('12abc' = 12 is true) and
    // PAD SPACE collations match '12 ': keep the indexable first term and add an exact byte
    // comparison (same shape as the string predicate).
    return sql<boolean>`${c} = ${value} and cast(${c} as binary) = cast(${value} as binary)`;
  }
  if (type !== 'string') return sql<boolean>`${c} = ${value}`;
  switch (dialect) {
    case 'postgres':
      return sql<boolean>`${c} = ${value} and ${c}::text collate "C" = ${value}`;
    case 'mysql':
      return sql<boolean>`${c} = ${value} and cast(${c} as binary) = cast(${value} as binary)`;
    case 'mssql':
      return sql<boolean>`${c} = ${value} and cast(cast(${c} as nvarchar(4000)) as varbinary(8000)) = cast(${value} as varbinary(8000))`;
    case 'bigquery':
    case 'snowflake':
    case 'clickhouse':
      return sql<boolean>`${c} = ${value}`;
  }
}
