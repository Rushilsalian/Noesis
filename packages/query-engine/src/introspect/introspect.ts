import type { SchemaResponse } from '@noesis/shared';
import type { DatasourceType } from '@noesis/shared';
import type { CompiledQuery, Connector } from '../types';

export const MAX_TABLES = 2_000;
export const MAX_COLUMNS = 20_000;
export const INTROSPECT_TIMEOUT_MS = 10_000;

/**
 * The demo role can read shared pg_catalog / information_schema (other products live in the
 * same database), so demo introspection exposes exactly these two tables, filtered in the
 * query and again after it.
 */
export const DEMO_ALLOWED_TABLES: readonly { schema: string; name: string }[] = [
  { schema: 'public', name: 'noesis_demo_customers' },
  { schema: 'public', name: 'noesis_demo_orders' },
];

export function isDemoAllowedTable(schema: string, name: string): boolean {
  return DEMO_ALLOWED_TABLES.some((t) => t.schema === schema && t.name === name);
}

export interface IntrospectOptions {
  type: DatasourceType;
  /** mysql: the configured database (a MySQL "schema"). */
  database?: string;
  /** Optional bound schema filter (ignored for demo, which is pinned). */
  schema?: string;
  /** Optional bound table filter (requires `schema`); used for targeted verification. */
  table?: string;
}

/** Fixed information_schema / sys queries; the only variable parts are bound parameters. */
export function buildIntrospectQuery(o: IntrospectOptions): CompiledQuery {
  if (o.type === 'demo') {
    return {
      sql: `select c.table_schema, c.table_name, t.table_type, c.column_name, c.data_type, c.is_nullable
from information_schema.columns c
join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
where c.table_schema = $1 and c.table_name in ($2, $3)
order by c.table_schema, c.table_name, c.ordinal_position
limit ${MAX_COLUMNS + 1}`,
      parameters: ['public', ...DEMO_ALLOWED_TABLES.map((t) => t.name)],
    };
  }
  if (o.type === 'postgres') {
    const filtered = o.schema !== undefined;
    return {
      sql: `select c.table_schema, c.table_name, t.table_type, c.column_name, c.data_type, c.is_nullable
from information_schema.columns c
join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
where ${filtered ? (o.table !== undefined ? 'c.table_schema = $1 and c.table_name = $2' : 'c.table_schema = $1') : "c.table_schema not in ('pg_catalog', 'information_schema')"}
order by c.table_schema, c.table_name, c.ordinal_position
limit ${MAX_COLUMNS + 1}`,
      parameters: filtered ? (o.table !== undefined ? [o.schema, o.table] : [o.schema]) : [],
    };
  }
  if (o.type === 'mysql') {
    return {
      sql: `select c.table_schema, c.table_name, t.table_type, c.column_name, c.data_type, c.is_nullable
from information_schema.columns c
join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
where c.table_schema = ?${o.table !== undefined ? ' and c.table_name = ?' : ''}
order by c.table_schema, c.table_name, c.ordinal_position
limit ${MAX_COLUMNS + 1}`,
      parameters: o.table !== undefined ? [o.schema ?? o.database ?? '', o.table] : [o.schema ?? o.database ?? ''],
    };
  }
  if (o.type === 'bigquery') {
    const filtered = o.schema !== undefined;
    return {
      sql: `select table_schema, table_name, 'BASE TABLE' as table_type, column_name, data_type, is_nullable
from INFORMATION_SCHEMA.COLUMNS
${filtered ? (o.table !== undefined ? 'where table_schema = @p0 and table_name = @p1' : 'where table_schema = @p0') : ''}
order by table_schema, table_name, ordinal_position
limit ${MAX_COLUMNS + 1}`,
      parameters: filtered ? (o.table !== undefined ? [o.schema, o.table] : [o.schema]) : [],
    };
  }
  if (o.type === 'snowflake') {
    const filtered = o.schema !== undefined;
    return {
      sql: `select table_schema, table_name, 'BASE TABLE' as table_type, column_name, data_type, is_nullable
from INFORMATION_SCHEMA.COLUMNS
where ${filtered ? (o.table !== undefined ? 'table_schema = :1 and table_name = :2' : 'table_schema = :1') : "table_schema <> 'INFORMATION_SCHEMA'"}
order by table_schema, table_name, ordinal_position
limit ${MAX_COLUMNS + 1}`,
      parameters: filtered ? (o.table !== undefined ? [o.schema, o.table] : [o.schema]) : [],
    };
  }
  if (o.type === 'clickhouse') {
    const filtered = o.table !== undefined;
    return {
      sql: `select database, table, 'BASE TABLE' as table_type, name, type, if(startsWith(type, 'Nullable('), 'YES', 'NO') as is_nullable
from system.columns
where database = {p0:String}${filtered ? ' and table = {p1:String}' : ''}
order by database, table, position
limit ${MAX_COLUMNS + 1}`,
      parameters: filtered ? [o.database ?? '', o.table] : [o.database ?? ''],
    };
  }
  const filtered = o.schema !== undefined;
  return {
    sql: `select top (${MAX_COLUMNS + 1}) s.name, o.name, o.type, c.name, ty.name, c.is_nullable
from sys.columns c
join sys.objects o on o.object_id = c.object_id
join sys.schemas s on s.schema_id = o.schema_id
join sys.types ty on ty.user_type_id = c.user_type_id
where o.type in ('U', 'V') and o.is_ms_shipped = 0
  and s.name not in ('sys', 'INFORMATION_SCHEMA')${filtered ? ' and s.name = @1' : ''}${filtered && o.table !== undefined ? ' and o.name = @2' : ''}
order by s.name, o.name, c.column_id`,
    parameters: filtered ? (o.table !== undefined ? [o.schema, o.table] : [o.schema]) : [],
  };
}

function asKind(type: DatasourceType, raw: unknown): 'table' | 'view' {
  const s = String(raw ?? '').toUpperCase();
  if (type === 'mssql') return s.trim() === 'V' ? 'view' : 'table';
  return s === 'VIEW' ? 'view' : 'table';
}

function asNullable(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number' || typeof raw === 'bigint') return Number(raw) !== 0;
  return String(raw ?? '').toUpperCase() === 'YES';
}

/** Groups rows (schema, table, kind, column, type, nullable) into tables and applies caps. */
export function buildSchemaResponse(type: DatasourceType, rows: unknown[][]): SchemaResponse {
  let truncated = rows.length > MAX_COLUMNS;
  const tables = new Map<string, SchemaResponse['tables'][number]>();
  for (const row of rows.slice(0, MAX_COLUMNS)) {
    const schema = String(row[0] ?? '');
    const name = String(row[1] ?? '');
    if (type === 'demo' && !isDemoAllowedTable(schema, name)) continue;
    const key = `${schema}\u0000${name}`;
    let t = tables.get(key);
    if (!t) {
      if (tables.size >= MAX_TABLES) {
        truncated = true;
        continue;
      }
      t = { schema, name, kind: asKind(type, row[2]), columns: [] };
      tables.set(key, t);
    }
    t.columns.push({ name: String(row[3] ?? ''), dataType: String(row[4] ?? ''), nullable: asNullable(row[5]) });
  }
  return { tables: [...tables.values()], truncated };
}

export async function introspectSchema(connector: Connector, o: IntrospectOptions): Promise<SchemaResponse> {
  const q = buildIntrospectQuery(o);
  const res = await connector.execute(q, { timeoutMs: INTROSPECT_TIMEOUT_MS, maxRows: MAX_COLUMNS + 1 });
  return buildSchemaResponse(o.type, res.rows);
}
