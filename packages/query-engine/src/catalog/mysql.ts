import { assertWithinCaps, foreignKeysOf, int, parseSnapshot, primaryKeysOf, runOptional, placeholders, str, text, type CatalogReader } from './types';

/**
 * Mirrors tools/lineage-cli/src/noesis_lineage/catalog/mysql_queries.py and mysql.py (information_schema
 * only). The connector runs each statement in START TRANSACTION READ ONLY with max_execution_time.
 */
const SYSTEM = "('mysql', 'information_schema', 'performance_schema', 'sys')";
const inList = (col: string, count: number): string =>
  count > 0 ? ` AND ${col} IN (${placeholders(count, () => '?')})` : '';

export const MYSQL_VERSION = 'SELECT VERSION()';
export const MYSQL_DB_NAME = 'SELECT DATABASE()';

/** The schema filter appears once per UNION branch, so the parameters repeat. */
// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mysqlObjects = (n: number): string =>
  "SELECT TABLE_SCHEMA, TABLE_NAME, CASE TABLE_TYPE WHEN 'VIEW' THEN 'V' ELSE 'U' END FROM information_schema.TABLES " +
  `WHERE TABLE_SCHEMA NOT IN ${SYSTEM}${inList('TABLE_SCHEMA', n)} UNION ALL ` +
  "SELECT ROUTINE_SCHEMA, ROUTINE_NAME, CASE ROUTINE_TYPE WHEN 'PROCEDURE' THEN 'P' ELSE 'FN' END FROM information_schema.ROUTINES " +
  `WHERE ROUTINE_SCHEMA NOT IN ${SYSTEM}${inList('ROUTINE_SCHEMA', n)} ORDER BY 1, 2`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mysqlColumns = (n: number): string =>
  'SELECT TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE FROM information_schema.COLUMNS ' +
  `WHERE TABLE_SCHEMA NOT IN ${SYSTEM}${inList('TABLE_SCHEMA', n)} ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mysqlForeignKeys = (n: number): string =>
  'SELECT CONSTRAINT_NAME, TABLE_SCHEMA, TABLE_NAME, REFERENCED_TABLE_SCHEMA, REFERENCED_TABLE_NAME, COLUMN_NAME, REFERENCED_COLUMN_NAME ' +
  'FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_NAME IS NOT NULL ' +
  `AND TABLE_SCHEMA NOT IN ${SYSTEM}${inList('TABLE_SCHEMA', n)} ORDER BY TABLE_SCHEMA, TABLE_NAME, CONSTRAINT_NAME, ORDINAL_POSITION`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mysqlPrimaryKeys = (n: number): string =>
  "SELECT TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE CONSTRAINT_NAME = 'PRIMARY' " +
  `AND TABLE_SCHEMA NOT IN ${SYSTEM}${inList('TABLE_SCHEMA', n)} ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mysqlRowCounts = (n: number): string =>
  'SELECT TABLE_SCHEMA, TABLE_NAME, COALESCE(TABLE_ROWS, 0) FROM information_schema.TABLES ' +
  `WHERE TABLE_TYPE = 'BASE TABLE' AND TABLE_SCHEMA NOT IN ${SYSTEM}${inList('TABLE_SCHEMA', n)} ORDER BY TABLE_SCHEMA, TABLE_NAME`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mysqlParameters = (n: number): string =>
  "SELECT SPECIFIC_SCHEMA, SPECIFIC_NAME, COALESCE(PARAMETER_MODE, 'IN'), PARAMETER_NAME, DTD_IDENTIFIER " +
  'FROM information_schema.PARAMETERS ' +
  `WHERE PARAMETER_NAME IS NOT NULL AND SPECIFIC_SCHEMA NOT IN ${SYSTEM}${inList('SPECIFIC_SCHEMA', n)} ORDER BY SPECIFIC_SCHEMA, SPECIFIC_NAME, ORDINAL_POSITION`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mysqlViews = (n: number): string =>
  'SELECT TABLE_SCHEMA, TABLE_NAME, VIEW_DEFINITION FROM information_schema.VIEWS ' +
  `WHERE TABLE_SCHEMA NOT IN ${SYSTEM}${inList('TABLE_SCHEMA', n)} ORDER BY TABLE_SCHEMA, TABLE_NAME`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mysqlRoutines = (n: number): string =>
  'SELECT ROUTINE_SCHEMA, ROUTINE_NAME, ROUTINE_TYPE, DTD_IDENTIFIER, ROUTINE_DEFINITION FROM information_schema.ROUTINES ' +
  `WHERE ROUTINE_SCHEMA NOT IN ${SYSTEM}${inList('ROUTINE_SCHEMA', n)} ORDER BY ROUTINE_SCHEMA, ROUTINE_NAME`;

const quote = (name: string): string => '`' + name.replaceAll('`', '``') + '`';

/** The CREATE text the parser reads; information_schema holds only the body. */
export function mysqlRoutineDefinition(
  schema: string,
  name: string,
  kind: string,
  returns: string | null,
  body: string,
  params: readonly (readonly [string, string, string])[],
): string {
  const isProc = kind.toUpperCase() === 'PROCEDURE';
  const head = `CREATE ${isProc ? 'PROCEDURE' : 'FUNCTION'} `;
  const ret = !isProc && returns ? ` RETURNS ${returns}` : '';
  const sig = params.map(([mode, pname, ptype]) => `${mode || 'IN'} ${quote(pname)} ${ptype}`).join(', ');
  return `${head}${quote(schema)}.${quote(name)}(${sig})${ret}\n${body}`;
}

export const readMysqlCatalog: CatalogReader = async (db, opts) => {
  const wanted = [...opts.schemas];
  const n = wanted.length;
  const twice = [...wanted, ...wanted];

  const version = str((await db.run(MYSQL_VERSION))[0]?.[0]);
  const dbName = text((await db.run(MYSQL_DB_NAME))[0]?.[0]) ?? '';

  const objects = (await db.run(mysqlObjects(n), twice)).map((r) => ({
    schema: str(r[0]),
    name: str(r[1]),
    type: str(r[2]),
  }));
  assertWithinCaps(objects, opts.maxObjects);

  const columns = (await db.run(mysqlColumns(n), wanted)).map((r) => ({
    schema: str(r[0]),
    table: str(r[1]),
    name: str(r[2]),
    dataType: str(r[3]),
    nullable: str(r[4]).toUpperCase() === 'YES',
  }));

  const foreignKeys = foreignKeysOf(await db.run(mysqlForeignKeys(n), wanted));
  const primaryKeys = primaryKeysOf(await runOptional(db, 'primary_keys', mysqlPrimaryKeys(n), wanted));

  const modules: { schema: string; name: string; definition: string | null }[] = [];
  for (const r of await db.run(mysqlViews(n), wanted)) {
    const body = text(r[2]);
    modules.push({
      schema: str(r[0]),
      name: str(r[1]),
      // no-string-sql: allow -- CREATE text for the lineage parser, never executed; names quoted by quote()
      definition: body ? `CREATE VIEW ${quote(str(r[0]))}.${quote(str(r[1]))} AS ${body}` : null,
    });
  }
  const routineParams = new Map<string, [string, string, string][]>();
  for (const r of await db.run(mysqlParameters(n), wanted)) {
    const key = `${str(r[0])}\u0000${str(r[1])}`;
    const list = routineParams.get(key) ?? [];
    list.push([str(r[2]).toUpperCase(), str(r[3]), str(r[4])]);
    routineParams.set(key, list);
  }
  for (const r of await db.run(mysqlRoutines(n), wanted)) {
    const body = text(r[4]); // NULL: no privilege, or an external routine
    const schema = str(r[0]);
    const name = str(r[1]);
    modules.push({
      schema,
      name,
      definition: body
        ? mysqlRoutineDefinition(schema, name, str(r[2]), text(r[3]), body, routineParams.get(`${schema}\u0000${name}`) ?? [])
        : null,
    });
  }
  const rowCounts = (await db.run(mysqlRowCounts(n), wanted)).map((r) => ({
    schema: str(r[0]),
    name: str(r[1]),
    rows: int(r[2]),
  }));

  return parseSnapshot({
    dialect: 'mysql',
    serverVersion: version,
    databaseName: dbName,
    objects,
    columns,
    modules,
    dependencies: [],
    foreignKeys,
    primaryKeys,
    triggers: [],
    synonyms: [],
    rowCounts,
  });
};
