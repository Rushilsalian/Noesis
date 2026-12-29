"""Constant, read-only PostgreSQL system catalog queries."""

from __future__ import annotations

SET_READ_ONLY = "SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY"
VERSION = "SELECT version()"
DB_NAME = "SELECT current_database()"

_SYS_FILTER = (
    "n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast') "
    "AND n.nspname NOT LIKE 'pg_temp_%' "
    "AND n.nspname NOT LIKE 'pg_toast_temp_%'"
)

OBJECTS = f"""
SELECT schema_name, obj_name, type_code
FROM (
  SELECT
    n.nspname AS schema_name,
    c.relname AS obj_name,
    CASE c.relkind
      WHEN 'r' THEN 'U'
      WHEN 'p' THEN 'U'
      WHEN 'v' THEN 'V'
      WHEN 'm' THEN 'V'
    END AS type_code
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('r', 'p', 'v', 'm')
    AND NOT c.relispartition
    AND {_SYS_FILTER}
  UNION ALL
  SELECT
    n.nspname AS schema_name,
    p.proname AS obj_name,
    CASE
      WHEN p.prokind = 'p' THEN 'P'
      WHEN p.proretset THEN 'IF'
      ELSE 'FN'
    END AS type_code
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  JOIN pg_catalog.pg_language l ON l.oid = p.prolang
  WHERE p.prokind IN ('f', 'p')
    AND l.lanname IN ('sql', 'plpgsql')
    AND {_SYS_FILTER}
) obj
ORDER BY schema_name, obj_name
"""

COLUMNS = f"""
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  a.attname AS column_name,
  pg_catalog.format_type(a.atttypid, a.atttypmod) AS data_type,
  NOT a.attnotnull AS is_nullable
FROM pg_catalog.pg_attribute a
JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE a.attnum > 0
  AND NOT a.attisdropped
  AND c.relkind IN ('r', 'p', 'v', 'm')
  AND NOT c.relispartition
  AND {_SYS_FILTER}
ORDER BY n.nspname, c.relname, a.attnum
"""

# Partitions are one table to the reader of a lineage graph: they are read as other names of
# their parent. A sub-partition points at its own parent, one level up.
PARTITIONS = f"""
SELECT
  n.nspname AS schema_name,
  c.relname AS partition_name,
  pn.nspname AS parent_schema,
  pc.relname AS parent_name
FROM pg_catalog.pg_inherits i
JOIN pg_catalog.pg_class c ON c.oid = i.inhrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
JOIN pg_catalog.pg_class pc ON pc.oid = i.inhparent
JOIN pg_catalog.pg_namespace pn ON pn.oid = pc.relnamespace
WHERE c.relispartition
  AND c.relkind IN ('r', 'p')
  AND {_SYS_FILTER}
ORDER BY n.nspname, c.relname
"""

# Triggers cloned onto partitions are included; the reader folds them into the parent table.
TRIGGERS = f"""
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  t.tgname AS trigger_name,
  t.tgtype::int AS trigger_type,
  t.tgenabled::text AS enabled,
  fn.nspname AS function_schema,
  p.proname AS function_name,
  l.lanname AS function_language,
  t.tgoldtable AS old_table,
  t.tgnewtable AS new_table
FROM pg_catalog.pg_trigger t
JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
JOIN pg_catalog.pg_proc p ON p.oid = t.tgfoid
JOIN pg_catalog.pg_namespace fn ON fn.oid = p.pronamespace
JOIN pg_catalog.pg_language l ON l.oid = p.prolang
WHERE NOT t.tgisinternal
  AND {_SYS_FILTER}
ORDER BY n.nspname, c.relname, t.tgname
"""

ROW_COUNTS = f"""
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  GREATEST(c.reltuples::bigint, 0) AS row_count
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind IN ('r', 'p')
  AND {_SYS_FILTER}
"""

FOREIGN_KEYS = f"""
SELECT
  con.conname AS fk_name,
  sn.nspname AS parent_schema,
  sc.relname AS parent_table,
  rn.nspname AS ref_schema,
  rc.relname AS ref_table,
  sa.attname AS col_name,
  ra.attname AS ref_col_name
FROM pg_catalog.pg_constraint con
JOIN pg_catalog.pg_class sc ON sc.oid = con.conrelid
JOIN pg_catalog.pg_namespace sn ON sn.oid = sc.relnamespace
JOIN pg_catalog.pg_class rc ON rc.oid = con.confrelid
JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
JOIN LATERAL unnest(con.conkey, con.confkey) WITH ORDINALITY AS k(attnum, ref_attnum, ord) ON true
JOIN pg_catalog.pg_attribute sa ON sa.attrelid = sc.oid AND sa.attnum = k.attnum
JOIN pg_catalog.pg_attribute ra ON ra.attrelid = rc.oid AND ra.attnum = k.ref_attnum
WHERE con.contype = 'f'
  AND NOT sc.relispartition
  AND NOT rc.relispartition
  AND {_SYS_FILTER.replace("n.nspname", "sn.nspname")}
ORDER BY con.conname, k.ord
"""

PRIMARY_KEYS = f"""
SELECT n.nspname AS schema_name, c.relname AS table_name, a.attname AS col_name
FROM pg_catalog.pg_constraint con
JOIN pg_catalog.pg_class c ON c.oid = con.conrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
JOIN LATERAL unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord) ON true
JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.attnum
WHERE con.contype = 'p'
  AND NOT c.relispartition
  AND {_SYS_FILTER}
ORDER BY n.nspname, c.relname, k.ord
"""

MODULES_ALL = f"""
SELECT schema_name, obj_name, definition
FROM (
  SELECT
    n.nspname AS schema_name,
    c.relname AS obj_name,
    CASE WHEN c.relkind = 'm'
      THEN 'CREATE MATERIALIZED VIEW '
        || quote_ident(n.nspname) || '.' || quote_ident(c.relname)
        || ' AS ' || pg_catalog.pg_get_viewdef(c.oid, true)
      ELSE 'CREATE VIEW '
        || quote_ident(n.nspname) || '.' || quote_ident(c.relname)
        || ' AS ' || pg_catalog.pg_get_viewdef(c.oid, true)
    END AS definition
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('v', 'm')
    AND {_SYS_FILTER}
  UNION ALL
  SELECT
    n.nspname AS schema_name,
    p.proname AS obj_name,
    pg_catalog.pg_get_functiondef(p.oid) AS definition
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  JOIN pg_catalog.pg_language l ON l.oid = p.prolang
  WHERE p.prokind IN ('f', 'p')
    AND l.lanname IN ('sql', 'plpgsql')
    AND {_SYS_FILTER}
) m
ORDER BY schema_name, obj_name
"""

MODULES_BY_SCHEMA = """
SELECT schema_name, obj_name, definition
FROM (
  SELECT
    n.nspname AS schema_name,
    c.relname AS obj_name,
    CASE WHEN c.relkind = 'm'
      THEN 'CREATE MATERIALIZED VIEW '
        || quote_ident(n.nspname) || '.' || quote_ident(c.relname)
        || ' AS ' || pg_catalog.pg_get_viewdef(c.oid, true)
      ELSE 'CREATE VIEW '
        || quote_ident(n.nspname) || '.' || quote_ident(c.relname)
        || ' AS ' || pg_catalog.pg_get_viewdef(c.oid, true)
    END AS definition
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('v', 'm')
    AND lower(n.nspname) = ANY(%s)
  UNION ALL
  SELECT
    n.nspname AS schema_name,
    p.proname AS obj_name,
    pg_catalog.pg_get_functiondef(p.oid) AS definition
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  JOIN pg_catalog.pg_language l ON l.oid = p.prolang
  WHERE p.prokind IN ('f', 'p')
    AND l.lanname IN ('sql', 'plpgsql')
    AND lower(n.nspname) = ANY(%s)
) m
ORDER BY schema_name, obj_name
"""

DEPENDENCIES_ALL = f"""
SELECT DISTINCT
  sn.nspname AS referencing_schema,
  sc.relname AS referencing_name,
  rn.nspname AS referenced_schema,
  rc.relname AS referenced_name
FROM pg_catalog.pg_depend d
JOIN pg_catalog.pg_rewrite rw ON rw.oid = d.objid
JOIN pg_catalog.pg_class sc ON sc.oid = rw.ev_class
JOIN pg_catalog.pg_namespace sn ON sn.oid = sc.relnamespace
JOIN pg_catalog.pg_class rc ON rc.oid = d.refobjid
JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
WHERE d.classid = 'pg_rewrite'::regclass
  AND d.refclassid = 'pg_class'::regclass
  AND sc.oid <> rc.oid
  AND {_SYS_FILTER.replace("n.nspname", "sn.nspname")}
  AND {_SYS_FILTER.replace("n.nspname", "rn.nspname")}
"""

DEPENDENCIES_BY_SCHEMA = f"""
SELECT DISTINCT
  sn.nspname AS referencing_schema,
  sc.relname AS referencing_name,
  rn.nspname AS referenced_schema,
  rc.relname AS referenced_name
FROM pg_catalog.pg_depend d
JOIN pg_catalog.pg_rewrite rw ON rw.oid = d.objid
JOIN pg_catalog.pg_class sc ON sc.oid = rw.ev_class
JOIN pg_catalog.pg_namespace sn ON sn.oid = sc.relnamespace
JOIN pg_catalog.pg_class rc ON rc.oid = d.refobjid
JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
WHERE d.classid = 'pg_rewrite'::regclass
  AND d.refclassid = 'pg_class'::regclass
  AND sc.oid <> rc.oid
  AND lower(sn.nspname) = ANY(%s)
  AND {_SYS_FILTER.replace("n.nspname", "rn.nspname")}
"""
