import { CatalogSnapshotV2 } from '@noesis/shared';
import { CatalogReadError, assertWithinCaps, int, placeholders, str, text, type CatalogReader } from './types';

/**
 * Mirrors tools/lineage-cli/src/noesis_lineage/catalog/snowflake_queries.py and snowflake.py. Nothing is
 * interpolated: the database comes from the connection and INFORMATION_SCHEMA views are read unqualified.
 * Snowflake cannot set a session read-only, so the hosted path relies on the role check (spec section 9).
 * The SQL API returns every value as a string.
 */
const inList = (col: string, count: number): string =>
  count > 0 ? ` AND ${col} IN (${placeholders(count, () => '?')})` : '';

export const SNOWFLAKE_VERSION = 'SELECT CURRENT_VERSION()';
export const SNOWFLAKE_DB_NAME = 'SELECT CURRENT_DATABASE()';
export const SNOWFLAKE_FOREIGN_KEYS = 'SHOW IMPORTED KEYS IN DATABASE';

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const snowflakeObjects = (n: number): string =>
  "SELECT TABLE_SCHEMA, TABLE_NAME, CASE WHEN TABLE_TYPE IN ('VIEW', 'MATERIALIZED VIEW') THEN 'V' ELSE 'U' END " +
  `FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA <> 'INFORMATION_SCHEMA'${inList('TABLE_SCHEMA', n)} UNION ALL ` +
  "SELECT FUNCTION_SCHEMA, FUNCTION_NAME, 'FN' FROM INFORMATION_SCHEMA.FUNCTIONS " +
  `WHERE FUNCTION_SCHEMA <> 'INFORMATION_SCHEMA'${inList('FUNCTION_SCHEMA', n)} UNION ALL ` +
  "SELECT PROCEDURE_SCHEMA, PROCEDURE_NAME, 'P' FROM INFORMATION_SCHEMA.PROCEDURES " +
  `WHERE PROCEDURE_SCHEMA <> 'INFORMATION_SCHEMA'${inList('PROCEDURE_SCHEMA', n)} ORDER BY 1, 2`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const snowflakeColumns = (n: number): string =>
  'SELECT TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, NUMERIC_PRECISION, NUMERIC_SCALE, IS_NULLABLE ' +
  `FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA <> 'INFORMATION_SCHEMA'${inList('TABLE_SCHEMA', n)} ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const snowflakeRowCounts = (n: number): string =>
  'SELECT TABLE_SCHEMA, TABLE_NAME, COALESCE(ROW_COUNT, 0) FROM INFORMATION_SCHEMA.TABLES ' +
  `WHERE TABLE_TYPE = 'BASE TABLE' AND TABLE_SCHEMA <> 'INFORMATION_SCHEMA'${inList('TABLE_SCHEMA', n)} ORDER BY TABLE_SCHEMA, TABLE_NAME`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const snowflakeViews = (n: number): string =>
  'SELECT TABLE_SCHEMA, TABLE_NAME, VIEW_DEFINITION FROM INFORMATION_SCHEMA.VIEWS ' +
  `WHERE TABLE_SCHEMA <> 'INFORMATION_SCHEMA'${inList('TABLE_SCHEMA', n)} ORDER BY TABLE_SCHEMA, TABLE_NAME`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const snowflakeFunctions = (n: number): string =>
  'SELECT FUNCTION_SCHEMA, FUNCTION_NAME, ARGUMENT_SIGNATURE, DATA_TYPE, FUNCTION_LANGUAGE, FUNCTION_DEFINITION FROM INFORMATION_SCHEMA.FUNCTIONS ' +
  `WHERE FUNCTION_SCHEMA <> 'INFORMATION_SCHEMA'${inList('FUNCTION_SCHEMA', n)} ORDER BY FUNCTION_SCHEMA, FUNCTION_NAME, ARGUMENT_SIGNATURE`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const snowflakeProcedures = (n: number): string =>
  'SELECT PROCEDURE_SCHEMA, PROCEDURE_NAME, ARGUMENT_SIGNATURE, DATA_TYPE, PROCEDURE_LANGUAGE, PROCEDURE_DEFINITION FROM INFORMATION_SCHEMA.PROCEDURES ' +
  `WHERE PROCEDURE_SCHEMA <> 'INFORMATION_SCHEMA'${inList('PROCEDURE_SCHEMA', n)} ORDER BY PROCEDURE_SCHEMA, PROCEDURE_NAME, ARGUMENT_SIGNATURE`;

const quote = (name: string): string => '"' + name.replaceAll('"', '""') + '"';
const literal = (body: string): string =>
  body.includes('$$') ? `'${body.replaceAll('\\', '\\\\').replaceAll("'", "''")}'` : `$$${body}$$`;

export function formatSnowflakeType(name: string, length: unknown, precision: unknown, scale: unknown): string {
  const lowered = name.toLowerCase();
  const p = text(precision);
  if (['number', 'decimal', 'numeric'].includes(lowered) && p !== null && p !== '') {
    return `number(${p},${int(scale)})`;
  }
  const len = int(length);
  if (['text', 'varchar', 'char'].includes(lowered) && len > 0) return `varchar(${len})`;
  return lowered;
}

export function snowflakeRoutineDefinition(
  kind: string,
  schema: string,
  name: string,
  signature: string,
  returns: string,
  language: string,
  body: string,
): string {
  const args = signature.startsWith('(') ? signature : `(${signature})`;
  const ret = returns ? ` RETURNS ${returns}` : '';
  return `CREATE ${kind} ${quote(schema)}.${quote(name)}${args}${ret} LANGUAGE ${language || 'SQL'} AS ${literal(body)}`;
}

export const readSnowflakeCatalog: CatalogReader = async (db, opts) => {
  const wanted = opts.schemas.map((s) => s.toUpperCase());
  const n = wanted.length;
  const thrice = [...wanted, ...wanted, ...wanted];

  const version = str((await db.run(SNOWFLAKE_VERSION))[0]?.[0]);
  const dbName = str((await db.run(SNOWFLAKE_DB_NAME))[0]?.[0]);

  const objects = (await db.run(snowflakeObjects(n), thrice)).map((r) => ({
    schema: str(r[0]),
    name: str(r[1]),
    type: str(r[2]),
  }));
  assertWithinCaps(objects, opts.maxObjects);

  const columns = (await db.run(snowflakeColumns(n), wanted)).map((r) => ({
    schema: str(r[0]),
    table: str(r[1]),
    name: str(r[2]),
    dataType: formatSnowflakeType(str(r[3]), r[4], r[5], r[6]),
    nullable: str(r[7]).toUpperCase() === 'YES',
  }));

  // SHOW IMPORTED KEYS: pk_schema(2), pk_table(3), fk_schema(6), fk_table(7), fk_column(8), key_sequence(9), fk_name(12).
  // A failure is not fatal (foreign keys are optional).
  const fk = new Map<string, { name: string; parentSchema: string; parentTable: string; refSchema: string; refTable: string; columns: string[] }>();
  try {
    const rows = [...(await db.run(SNOWFLAKE_FOREIGN_KEYS))].sort(
      (a, b) => str(a[12]).localeCompare(str(b[12])) || int(a[9]) - int(b[9]),
    );
    for (const r of rows) {
      if (wanted.length > 0 && !wanted.includes(str(r[6]).toUpperCase())) continue;
      const key = [r[12], r[6], r[7], r[2], r[3]].map(str).join('\u0000');
      const entry = fk.get(key) ?? {
        name: str(r[12]),
        parentSchema: str(r[6]),
        parentTable: str(r[7]),
        refSchema: str(r[2]),
        refTable: str(r[3]),
        columns: [],
      };
      entry.columns.push(str(r[8]));
      fk.set(key, entry);
    }
  } catch (e) {
    // Budget errors must still stop the scan; only a failed SHOW is tolerated.
    if (e instanceof CatalogReadError && (e.code === 'catalog_too_large' || e.code === 'catalog_timeout')) throw e;
  }

  const modules: { schema: string; name: string; definition: string | null }[] = [];
  for (const r of await db.run(snowflakeViews(n), wanted)) {
    const body = str(r[2]).trim();
    modules.push({ schema: str(r[0]), name: str(r[1]), definition: body || null });
  }
  for (const [kind, sql] of [
    ['FUNCTION', snowflakeFunctions(n)],
    ['PROCEDURE', snowflakeProcedures(n)],
  ] as const) {
    const seen = new Set<string>();
    for (const r of await db.run(sql, wanted)) {
      const schema = str(r[0]);
      const name = str(r[1]);
      const key = `${schema}\u0000${name}`;
      if (seen.has(key)) continue; // overloads share one node id; only the first is parsed
      seen.add(key);
      const body = str(r[5]);
      modules.push({
        schema,
        name,
        definition: body ? snowflakeRoutineDefinition(kind, schema, name, str(r[2]), str(r[3]), str(r[4]), body) : null,
      });
    }
  }
  const rowCounts = (await db.run(snowflakeRowCounts(n), wanted)).map((r) => ({
    schema: str(r[0]),
    name: str(r[1]),
    rows: int(r[2]),
  }));

  return CatalogSnapshotV2.parse({
    formatVersion: 2,
    dialect: 'snowflake',
    serverVersion: version,
    databaseName: dbName,
    objects,
    columns,
    modules,
    dependencies: [],
    foreignKeys: [...fk.values()],
    synonyms: [],
    rowCounts,
  });
};
