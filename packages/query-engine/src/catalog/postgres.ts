import type { CatalogTrigger, LineageTriggerEvent, LineageTriggerTiming } from '@noesis/shared';
import { assertWithinCaps, foreignKeysOf, int, parseSnapshot, primaryKeysOf, runOptional, str, text, type CatalogReader } from './types';

/** Mirrors tools/lineage-cli/src/noesis_lineage/catalog/pg_queries.py (constant SELECTs, bound filters). */
const sys = (col: string): string =>
  `${col} NOT IN ('pg_catalog', 'information_schema', 'pg_toast') AND ${col} NOT LIKE 'pg_temp_%' AND ${col} NOT LIKE 'pg_toast_temp_%'`;
const scoped = (col: string, on: boolean): string => (on ? ` AND lower(${col}) = ANY($1::text[])` : '');

export const PG_VERSION = 'SELECT version()';
export const PG_DB_NAME = 'SELECT current_database()';

export function pgObjects(scopedBy: boolean): string {
  // no-string-sql: allow -- only constant fragments (sys, scoped) are interpolated; the schema filter binds as $1
  return `
SELECT schema_name, obj_name, type_code FROM (
  SELECT n.nspname AS schema_name, c.relname AS obj_name,
    CASE c.relkind WHEN 'r' THEN 'U' WHEN 'p' THEN 'U' WHEN 'v' THEN 'V' WHEN 'm' THEN 'V' END AS type_code
  FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('r', 'p', 'v', 'm') AND ${sys('n.nspname')}${scoped('n.nspname', scopedBy)}
  UNION ALL
  SELECT n.nspname AS schema_name, p.proname AS obj_name,
    CASE WHEN p.prokind = 'p' THEN 'P' WHEN p.proretset THEN 'IF' ELSE 'FN' END AS type_code
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  JOIN pg_catalog.pg_language l ON l.oid = p.prolang
  WHERE p.prokind IN ('f', 'p') AND l.lanname IN ('sql', 'plpgsql') AND ${sys('n.nspname')}${scoped('n.nspname', scopedBy)}
) obj ORDER BY schema_name, obj_name`;
}

export function pgColumns(scopedBy: boolean): string {
  // no-string-sql: allow -- only constant fragments (sys, scoped) are interpolated; the schema filter binds as $1
  return `
SELECT n.nspname AS schema_name, c.relname AS table_name, a.attname AS column_name,
  pg_catalog.format_type(a.atttypid, a.atttypmod) AS data_type, NOT a.attnotnull AS is_nullable
FROM pg_catalog.pg_attribute a
JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE a.attnum > 0 AND NOT a.attisdropped AND c.relkind IN ('r', 'p', 'v', 'm')
  AND ${sys('n.nspname')}${scoped('n.nspname', scopedBy)}
ORDER BY n.nspname, c.relname, a.attnum`;
}

export function pgRowCounts(scopedBy: boolean): string {
  // no-string-sql: allow -- only constant fragments (sys, scoped) are interpolated; the schema filter binds as $1
  return `
SELECT n.nspname AS schema_name, c.relname AS table_name, GREATEST(c.reltuples::bigint, 0) AS row_count
FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind IN ('r', 'p') AND ${sys('n.nspname')}${scoped('n.nspname', scopedBy)}
ORDER BY n.nspname, c.relname`;
}

export function pgForeignKeys(scopedBy: boolean): string {
  // no-string-sql: allow -- only constant fragments (sys, scoped) are interpolated; the schema filter binds as $1
  return `
SELECT con.conname AS fk_name, sn.nspname AS parent_schema, sc.relname AS parent_table,
  rn.nspname AS ref_schema, rc.relname AS ref_table, sa.attname AS column_name, ra.attname AS ref_column_name
FROM pg_catalog.pg_constraint con
JOIN pg_catalog.pg_class sc ON sc.oid = con.conrelid
JOIN pg_catalog.pg_namespace sn ON sn.oid = sc.relnamespace
JOIN pg_catalog.pg_class rc ON rc.oid = con.confrelid
JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
JOIN LATERAL unnest(con.conkey, con.confkey) WITH ORDINALITY AS k(attnum, ref_attnum, ord) ON true
JOIN pg_catalog.pg_attribute sa ON sa.attrelid = sc.oid AND sa.attnum = k.attnum
JOIN pg_catalog.pg_attribute ra ON ra.attrelid = rc.oid AND ra.attnum = k.ref_attnum
WHERE con.contype = 'f' AND ${sys('sn.nspname')}${scoped('sn.nspname', scopedBy)}
ORDER BY con.conname, k.ord`;
}

export function pgPrimaryKeys(scopedBy: boolean): string {
  // no-string-sql: allow -- only constant fragments (sys, scoped) are interpolated; the schema filter binds as $1
  return `
SELECT n.nspname AS schema_name, c.relname AS table_name, a.attname AS column_name
FROM pg_catalog.pg_constraint con
JOIN pg_catalog.pg_class c ON c.oid = con.conrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
JOIN LATERAL unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord) ON true
JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.attnum
WHERE con.contype = 'p' AND ${sys('n.nspname')}${scoped('n.nspname', scopedBy)}
ORDER BY n.nspname, c.relname, k.ord`;
}

export function pgModules(scopedBy: boolean): string {
  // no-string-sql: allow -- only constant fragments (sys, scoped) are interpolated; the schema filter binds as $1
  return `
SELECT schema_name, obj_name, definition FROM (
  SELECT n.nspname AS schema_name, c.relname AS obj_name,
    CASE WHEN c.relkind = 'm'
      THEN 'CREATE MATERIALIZED VIEW ' || quote_ident(n.nspname) || '.' || quote_ident(c.relname) || ' AS ' || pg_catalog.pg_get_viewdef(c.oid, true)
      ELSE 'CREATE VIEW ' || quote_ident(n.nspname) || '.' || quote_ident(c.relname) || ' AS ' || pg_catalog.pg_get_viewdef(c.oid, true)
    END AS definition
  FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('v', 'm') AND ${sys('n.nspname')}${scoped('n.nspname', scopedBy)}
  UNION ALL
  SELECT n.nspname AS schema_name, p.proname AS obj_name, pg_catalog.pg_get_functiondef(p.oid) AS definition
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  JOIN pg_catalog.pg_language l ON l.oid = p.prolang
  WHERE p.prokind IN ('f', 'p') AND l.lanname IN ('sql', 'plpgsql') AND ${sys('n.nspname')}${scoped('n.nspname', scopedBy)}
) m ORDER BY schema_name, obj_name`;
}

export function pgDependencies(scopedBy: boolean): string {
  // no-string-sql: allow -- only constant fragments (sys, scoped) are interpolated; the schema filter binds as $1
  return `
SELECT DISTINCT sn.nspname AS referencing_schema, sc.relname AS referencing_name,
  rn.nspname AS referenced_schema, rc.relname AS referenced_name
FROM pg_catalog.pg_depend d
JOIN pg_catalog.pg_rewrite rw ON rw.oid = d.objid
JOIN pg_catalog.pg_class sc ON sc.oid = rw.ev_class
JOIN pg_catalog.pg_namespace sn ON sn.oid = sc.relnamespace
JOIN pg_catalog.pg_class rc ON rc.oid = d.refobjid
JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
WHERE d.classid = 'pg_rewrite'::regclass AND d.refclassid = 'pg_class'::regclass AND sc.oid <> rc.oid
  AND ${sys('sn.nspname')}${scoped('sn.nspname', scopedBy)} AND ${sys('rn.nspname')}
ORDER BY 1, 2, 3, 4`;
}

/** Partitions are separate tables here, so the triggers PostgreSQL clones onto them are left out. */
export function pgTriggers(scopedBy: boolean): string {
  // no-string-sql: allow -- only constant fragments (sys, scoped) are interpolated; the schema filter binds as $1
  return `
SELECT n.nspname AS schema_name, c.relname AS table_name, t.tgname AS trigger_name, t.tgtype::int AS trigger_type,
  t.tgenabled::text AS enabled, fn.nspname AS function_schema, p.proname AS function_name, l.lanname AS function_language,
  t.tgoldtable AS old_table, t.tgnewtable AS new_table
FROM pg_catalog.pg_trigger t
JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
JOIN pg_catalog.pg_proc p ON p.oid = t.tgfoid
JOIN pg_catalog.pg_namespace fn ON fn.oid = p.pronamespace
JOIN pg_catalog.pg_language l ON l.oid = p.prolang
WHERE NOT t.tgisinternal AND COALESCE(to_jsonb(t) ->> 'tgparentid', '0') = '0'
  AND ${sys('n.nspname')}${scoped('n.nspname', scopedBy)}
ORDER BY n.nspname, c.relname, t.tgname`;
}

/** `pg_trigger.tgtype` bits (src/include/catalog/pg_trigger.h). */
const PG_EVENT_BITS: readonly (readonly [LineageTriggerEvent, number])[] = [
  ['insert', 1 << 2],
  ['update', 1 << 4],
  ['delete', 1 << 3],
  ['truncate', 1 << 5],
];
const PG_BEFORE = 1 << 1;
const PG_INSTEAD = 1 << 6;

export function pgTriggerFlags(tgtype: number): { timing: LineageTriggerTiming; events: LineageTriggerEvent[] } {
  return {
    timing: tgtype & PG_BEFORE ? 'before' : tgtype & PG_INSTEAD ? 'instead_of' : 'after',
    events: PG_EVENT_BITS.filter(([, bit]) => tgtype & bit).map(([event]) => event),
  };
}

export const readPostgresCatalog: CatalogReader = async (db, opts) => {
  const wanted = opts.schemas.map((s) => s.toLowerCase());
  const on = wanted.length > 0;
  const params: unknown[] = on ? [wanted] : [];

  const version = str((await db.run(PG_VERSION))[0]?.[0]);
  const dbName = str((await db.run(PG_DB_NAME))[0]?.[0]);

  const objects = (await db.run(pgObjects(on), params)).map((r) => ({
    schema: str(r[0]),
    name: str(r[1]),
    type: str(r[2]).trim(),
  }));
  assertWithinCaps(objects, opts.maxObjects);

  const columns = (await db.run(pgColumns(on), params)).map((r) => ({
    schema: str(r[0]),
    table: str(r[1]),
    name: str(r[2]),
    dataType: str(r[3]),
    nullable: r[4] === true || r[4] === 't' || r[4] === 'true',
  }));

  const foreignKeys = foreignKeysOf(await db.run(pgForeignKeys(on), params));
  const primaryKeys = primaryKeysOf(await runOptional(db, 'primary_keys', pgPrimaryKeys(on), params));

  const modules = (await db.run(pgModules(on), params)).map((r) => ({
    schema: str(r[0]),
    name: str(r[1]),
    definition: text(r[2]),
  }));
  const dependencies = (await db.run(pgDependencies(on), params)).map((r) => ({
    referencingSchema: str(r[0]),
    referencingName: str(r[1]),
    referencedSchema: text(r[2]),
    referencedName: str(r[3]),
  }));
  const triggers = (await runOptional(db, 'triggers', pgTriggers(on), params)).map((r): CatalogTrigger => {
    const language = str(r[7]);
    return {
      schema: str(r[0]),
      name: `${str(r[1])}.${str(r[2])}`,
      parentSchema: str(r[0]),
      parentName: str(r[1]),
      ...pgTriggerFlags(int(r[3])),
      enabled: str(r[4]) !== 'D',
      definition: null,
      functionSchema: str(r[5]),
      functionName: str(r[6]),
      ...(language === 'sql' || language === 'plpgsql' ? {} : { language }),
      ...(r[8] == null ? {} : { oldTable: str(r[8]) }),
      ...(r[9] == null ? {} : { newTable: str(r[9]) }),
    };
  });
  const rowCounts = (await db.run(pgRowCounts(on), params)).map((r) => ({
    schema: str(r[0]),
    name: str(r[1]),
    rows: int(r[2]),
  }));

  return parseSnapshot({
    dialect: 'postgres',
    serverVersion: version,
    databaseName: dbName,
    objects,
    columns,
    modules,
    dependencies,
    foreignKeys,
    primaryKeys,
    synonyms: [],
    rowCounts,
    triggers,
  });
};
