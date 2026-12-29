import type { CatalogTrigger, LineageTriggerEvent } from '@noesis/shared';
import {
  assertWithinCaps,
  foreignKeysOf,
  int,
  parseSnapshot,
  placeholders,
  primaryKeysOf,
  runOptional,
  str,
  text,
  type CatalogReader,
} from './types';

/**
 * Mirrors tools/lineage-cli/src/noesis_lineage/catalog/queries.py. The connector wraps every batch in a
 * transaction that is rolled back in the same batch (rule 9); parameters bind as @1, @2, ...
 * `SET LOCK_TIMEOUT` is prefixed to each batch because every statement runs on its own request.
 */
const LOCK = 'SET LOCK_TIMEOUT 5000; ';

export const MSSQL_VERSION = `${LOCK}SELECT @@VERSION`;
export const MSSQL_DB_NAME = `${LOCK}SELECT DB_NAME()`;

const inList = (col: string, count: number): string =>
  count > 0 ? ` AND ${col} IN (${placeholders(count, (i) => `@${i}`)})` : '';

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mssqlObjects = (n: number): string =>
  `${LOCK}SELECT s.name AS schema_name, o.name AS obj_name, o.type AS type_code FROM sys.objects AS o JOIN sys.schemas AS s ON s.schema_id = o.schema_id ` +
  `WHERE o.is_ms_shipped = 0 AND o.type IN ('U', 'V', 'P', 'FN', 'IF', 'TF', 'SN')${inList('s.name', n)} ORDER BY s.name, o.name`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mssqlColumns = (n: number): string =>
  `${LOCK}SELECT s.name AS schema_name, o.name AS obj_name, c.name AS column_name, COALESCE(bt.name, ut.name) AS type_name, c.max_length AS max_length, c.precision AS num_precision, c.scale AS num_scale, c.is_nullable AS is_nullable ` +
  'FROM sys.columns AS c JOIN sys.objects AS o ON o.object_id = c.object_id ' +
  'JOIN sys.schemas AS s ON s.schema_id = o.schema_id ' +
  'JOIN sys.types AS ut ON ut.user_type_id = c.user_type_id ' +
  'LEFT JOIN sys.types AS bt ON bt.user_type_id = c.system_type_id AND bt.is_user_defined = 0 ' +
  `WHERE o.is_ms_shipped = 0 AND o.type IN ('U', 'V')${inList('s.name', n)} ORDER BY s.name, o.name, c.column_id`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mssqlSynonyms = (n: number): string =>
  `${LOCK}SELECT s.name AS schema_name, y.name AS synonym_name, y.base_object_name AS base_object_name FROM sys.synonyms AS y JOIN sys.schemas AS s ON s.schema_id = y.schema_id ` +
  `WHERE 1 = 1${inList('s.name', n)} ORDER BY s.name, y.name`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mssqlForeignKeys = (n: number): string =>
  `${LOCK}SELECT fk.name AS fk_name, ps.name AS parent_schema, po.name AS parent_table, rs.name AS ref_schema, ro.name AS ref_table, pc.name AS column_name, rc.name AS ref_column_name FROM sys.foreign_keys AS fk ` +
  'JOIN sys.foreign_key_columns AS fkc ON fkc.constraint_object_id = fk.object_id ' +
  'JOIN sys.objects AS po ON po.object_id = fk.parent_object_id JOIN sys.schemas AS ps ON ps.schema_id = po.schema_id ' +
  'JOIN sys.objects AS ro ON ro.object_id = fk.referenced_object_id JOIN sys.schemas AS rs ON rs.schema_id = ro.schema_id ' +
  'JOIN sys.columns AS pc ON pc.object_id = fkc.parent_object_id AND pc.column_id = fkc.parent_column_id ' +
  'JOIN sys.columns AS rc ON rc.object_id = fkc.referenced_object_id AND rc.column_id = fkc.referenced_column_id ' +
  `WHERE 1 = 1${inList('ps.name', n)} ORDER BY fk.name, fkc.constraint_column_id`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mssqlPrimaryKeys = (n: number): string =>
  `${LOCK}SELECT s.name AS schema_name, o.name AS obj_name, c.name AS column_name FROM sys.key_constraints AS kc ` +
  'JOIN sys.objects AS o ON o.object_id = kc.parent_object_id JOIN sys.schemas AS s ON s.schema_id = o.schema_id ' +
  'JOIN sys.index_columns AS ic ON ic.object_id = kc.parent_object_id AND ic.index_id = kc.unique_index_id ' +
  'JOIN sys.columns AS c ON c.object_id = ic.object_id AND c.column_id = ic.column_id ' +
  `WHERE kc.type = 'PK' AND o.type = 'U' AND o.is_ms_shipped = 0 AND ic.key_ordinal > 0${inList('s.name', n)} ORDER BY s.name, o.name, ic.key_ordinal`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mssqlRowCounts = (n: number): string =>
  `${LOCK}SELECT s.name AS schema_name, o.name AS obj_name, SUM(ps.row_count) AS row_count FROM sys.dm_db_partition_stats AS ps ` +
  'JOIN sys.objects AS o ON o.object_id = ps.object_id JOIN sys.schemas AS s ON s.schema_id = o.schema_id ' +
  `WHERE ps.index_id IN (0, 1) AND o.type = 'U' AND o.is_ms_shipped = 0${inList('s.name', n)} GROUP BY s.name, o.name ORDER BY s.name, o.name`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mssqlModules = (n: number): string =>
  `${LOCK}SELECT s.name AS schema_name, o.name AS obj_name, m.definition AS definition FROM sys.sql_modules AS m ` +
  'JOIN sys.objects AS o ON o.object_id = m.object_id JOIN sys.schemas AS s ON s.schema_id = o.schema_id ' +
  `WHERE o.is_ms_shipped = 0 AND o.type IN ('V', 'P', 'FN', 'IF', 'TF')${inList('s.name', n)} ORDER BY s.name, o.name`;

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mssqlDependencies = (n: number): string =>
  `${LOCK}SELECT rs.name AS referencing_schema, ro.name AS referencing_name, d.referenced_server_name AS referenced_server, d.referenced_database_name AS referenced_database, d.referenced_schema_name AS referenced_schema, d.referenced_entity_name AS referenced_name ` +
  'FROM sys.sql_expression_dependencies AS d JOIN sys.objects AS ro ON ro.object_id = d.referencing_id ' +
  'JOIN sys.schemas AS rs ON rs.schema_id = ro.schema_id ' +
  `WHERE d.referencing_class = 1 AND ro.is_ms_shipped = 0 AND d.referenced_entity_name IS NOT NULL${inList('rs.name', n)} ` +
  'ORDER BY rs.name, ro.name, d.referenced_entity_name';

// no-string-sql: allow -- only constants, literal column names and bound-placeholder lists (inList) are interpolated; values bind as parameters
export const mssqlTriggers = (n: number): string =>
  `${LOCK}SELECT s.name AS schema_name, o.name AS table_name, t.name AS trigger_name, t.type AS type_code, t.is_instead_of_trigger AS is_instead_of, t.is_disabled AS is_disabled, ` +
  '(SELECT COUNT(*) FROM sys.trigger_events AS e WHERE e.object_id = t.object_id AND e.type = 1) AS on_insert, ' +
  '(SELECT COUNT(*) FROM sys.trigger_events AS e WHERE e.object_id = t.object_id AND e.type = 2) AS on_update, ' +
  '(SELECT COUNT(*) FROM sys.trigger_events AS e WHERE e.object_id = t.object_id AND e.type = 3) AS on_delete, m.definition AS definition ' +
  'FROM sys.triggers AS t JOIN sys.objects AS o ON o.object_id = t.parent_id JOIN sys.schemas AS s ON s.schema_id = o.schema_id ' +
  'LEFT JOIN sys.sql_modules AS m ON m.object_id = t.object_id ' +
  `WHERE t.parent_class = 1 AND t.is_ms_shipped = 0${inList('s.name', n)} ORDER BY s.name, t.name`;

export function formatMssqlType(name: string, maxLength: number, precision: number, scale: number): string {
  const lowered = name.toLowerCase();
  if (lowered === 'nvarchar' || lowered === 'nchar') {
    return maxLength === -1 ? `${lowered}(max)` : `${lowered}(${Math.trunc(maxLength / 2)})`;
  }
  if (['varchar', 'char', 'varbinary', 'binary'].includes(lowered)) {
    return maxLength === -1 ? `${lowered}(max)` : `${lowered}(${maxLength})`;
  }
  if (lowered === 'decimal' || lowered === 'numeric') return `${lowered}(${precision},${scale})`;
  if (['datetime2', 'datetimeoffset', 'time'].includes(lowered)) return `${lowered}(${scale})`;
  return lowered;
}

const flag = (v: unknown): boolean => v === true || v === 1 || v === '1';

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export const readMssqlCatalog: CatalogReader = async (db, opts) => {
  const params = [...opts.schemas];
  const n = params.length;

  const version = str((await db.run(MSSQL_VERSION))[0]?.[0]);
  const dbName = str((await db.run(MSSQL_DB_NAME))[0]?.[0]);

  const objects = (await db.run(mssqlObjects(n), params)).map((r) => ({
    schema: str(r[0]),
    name: str(r[1]),
    type: str(r[2]).trim(),
  }));
  assertWithinCaps(objects, opts.maxObjects);

  const columns = (await db.run(mssqlColumns(n), params)).map((r) => ({
    schema: str(r[0]),
    table: str(r[1]),
    name: str(r[2]),
    dataType: formatMssqlType(str(r[3]), num(r[4]), num(r[5]), num(r[6])),
    nullable: flag(r[7]),
  }));
  const synonyms = (await db.run(mssqlSynonyms(n), params)).map((r) => ({
    schema: str(r[0]),
    name: str(r[1]),
    baseObjectName: str(r[2]),
  }));

  const foreignKeys = foreignKeysOf(await db.run(mssqlForeignKeys(n), params));
  const primaryKeys = primaryKeysOf(await runOptional(db, 'primary_keys', mssqlPrimaryKeys(n), params));

  const modules = (await db.run(mssqlModules(n), params)).map((r) => ({
    schema: str(r[0]),
    name: str(r[1]),
    definition: text(r[2]),
  }));
  const dependencies = (await db.run(mssqlDependencies(n), params)).map((r) => ({
    referencingSchema: str(r[0]),
    referencingName: str(r[1]),
    referencedServer: text(r[2]),
    referencedDatabase: text(r[3]),
    referencedSchema: text(r[4]),
    referencedName: str(r[5]),
  }));
  const triggers = (await runOptional(db, 'triggers', mssqlTriggers(n), params)).map((r): CatalogTrigger => {
    const events: LineageTriggerEvent[] = [];
    if (num(r[6]) > 0) events.push('insert');
    if (num(r[7]) > 0) events.push('update');
    if (num(r[8]) > 0) events.push('delete');
    return {
      schema: str(r[0]),
      name: str(r[2]),
      parentSchema: str(r[0]),
      parentName: str(r[1]),
      timing: flag(r[4]) ? 'instead_of' : 'after',
      events,
      enabled: !flag(r[5]),
      definition: text(r[9]),
      ...(str(r[3]).trim() === 'TA' ? { language: 'clr' } : {}),
    };
  });
  const rowCounts = (await db.run(mssqlRowCounts(n), params)).map((r) => ({
    schema: str(r[0]),
    name: str(r[1]),
    rows: int(r[2]),
  }));

  return parseSnapshot({
    dialect: 'tsql',
    serverVersion: version,
    databaseName: dbName,
    objects,
    columns,
    modules,
    dependencies,
    foreignKeys,
    primaryKeys,
    synonyms,
    rowCounts,
    triggers,
  });
};
