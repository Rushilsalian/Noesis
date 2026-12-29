"""Fixed, constant Oracle catalog queries (``ALL_*`` dictionary views only).

Owner filters are bound ``:n`` parameters; only the placeholder count is interpolated.
"""

from __future__ import annotations

SET_READ_ONLY = "SET TRANSACTION READ ONLY"
VERSION = "SELECT version FROM product_component_version WHERE ROWNUM = 1"
DB_NAME = "SELECT SYS_CONTEXT('USERENV', 'DB_NAME') FROM dual"
CURRENT_SCHEMA = "SELECT SYS_CONTEXT('USERENV', 'CURRENT_SCHEMA') FROM dual"

_SYSTEM_OWNERS = (
    "('SYS', 'SYSTEM', 'XDB', 'CTXSYS', 'MDSYS', 'ORDSYS', 'ORDDATA', 'ORDPLUGINS', 'OUTLN', "
    "'DBSNMP', 'APPQOSSYS', 'WMSYS', 'LBACSYS', 'DVSYS', 'DVF', 'AUDSYS', 'OJVMSYS', 'DBSFWUSER', "
    "'GSMADMIN_INTERNAL', 'GGSYS', 'REMOTE_SCHEDULER_AGENT', 'SYSBACKUP', 'SYSDG', 'SYSKM', "
    "'SYSRAC', 'SI_INFORMTN_SCHEMA', 'OLAPSYS', 'ANONYMOUS', 'PUBLIC')"
)


def _owner_filter(column: str) -> str:
    return f"{column} NOT IN {_SYSTEM_OWNERS} AND {column} NOT LIKE 'APEX\\_%' ESCAPE '\\'"


OBJECTS = (
    "SELECT OWNER, OBJECT_NAME, CASE OBJECT_TYPE WHEN 'TABLE' THEN 'U' WHEN 'VIEW' THEN 'V' "
    "WHEN 'PROCEDURE' THEN 'P' ELSE 'FN' END "
    "FROM ALL_OBJECTS "
    "WHERE OBJECT_TYPE IN ('TABLE', 'VIEW', 'PROCEDURE', 'FUNCTION') "
    f"AND {_owner_filter('OWNER')} AND OBJECT_NAME NOT LIKE 'BIN$%' "
    "ORDER BY OWNER, OBJECT_NAME"
)

COLUMNS = (
    "SELECT c.OWNER, c.TABLE_NAME, c.COLUMN_NAME, c.DATA_TYPE, c.DATA_LENGTH, c.DATA_PRECISION, "
    "c.DATA_SCALE, c.NULLABLE "
    "FROM ALL_TAB_COLUMNS c "
    "JOIN ALL_OBJECTS o ON o.OWNER = c.OWNER AND o.OBJECT_NAME = c.TABLE_NAME "
    "AND o.OBJECT_TYPE IN ('TABLE', 'VIEW') "
    f"WHERE {_owner_filter('c.OWNER')} "
    "ORDER BY c.OWNER, c.TABLE_NAME, c.COLUMN_ID"
)

SYNONYMS = (
    "SELECT OWNER, SYNONYM_NAME, TABLE_OWNER, TABLE_NAME, DB_LINK FROM ALL_SYNONYMS "
    f"WHERE {_owner_filter('OWNER')} AND TABLE_OWNER IS NOT NULL ORDER BY OWNER, SYNONYM_NAME"
)

FOREIGN_KEYS = (
    "SELECT c.CONSTRAINT_NAME, c.OWNER, c.TABLE_NAME, r.OWNER, r.TABLE_NAME, cc.COLUMN_NAME, "
    "rcc.COLUMN_NAME "
    "FROM ALL_CONSTRAINTS c "
    "JOIN ALL_CONSTRAINTS r ON r.OWNER = c.R_OWNER AND r.CONSTRAINT_NAME = c.R_CONSTRAINT_NAME "
    "JOIN ALL_CONS_COLUMNS cc ON cc.OWNER = c.OWNER AND cc.CONSTRAINT_NAME = c.CONSTRAINT_NAME "
    "LEFT JOIN ALL_CONS_COLUMNS rcc ON rcc.OWNER = r.OWNER "
    "AND rcc.CONSTRAINT_NAME = r.CONSTRAINT_NAME AND rcc.POSITION = cc.POSITION "
    f"WHERE c.CONSTRAINT_TYPE = 'R' AND {_owner_filter('c.OWNER')} "
    "ORDER BY c.OWNER, c.TABLE_NAME, c.CONSTRAINT_NAME, cc.POSITION"
)

PRIMARY_KEYS = (
    "SELECT c.OWNER, c.TABLE_NAME, cc.COLUMN_NAME "
    "FROM ALL_CONSTRAINTS c "
    "JOIN ALL_CONS_COLUMNS cc ON cc.OWNER = c.OWNER AND cc.CONSTRAINT_NAME = c.CONSTRAINT_NAME "
    f"WHERE c.CONSTRAINT_TYPE = 'P' AND {_owner_filter('c.OWNER')} "
    "AND c.TABLE_NAME NOT LIKE 'BIN$%' "
    "ORDER BY c.OWNER, c.TABLE_NAME, cc.POSITION"
)

ROW_COUNTS = (
    "SELECT OWNER, TABLE_NAME, NVL(NUM_ROWS, 0) FROM ALL_TABLES "
    f"WHERE {_owner_filter('OWNER')} ORDER BY OWNER, TABLE_NAME"
)


def _in_clause(column: str, count: int, first: int = 1) -> str:
    if count <= 0:
        return ""
    return f" AND {column} IN ({', '.join(f':{first + i}' for i in range(count))})"


def views(owner_count: int) -> str:
    return (
        "SELECT OWNER, VIEW_NAME, TEXT FROM ALL_VIEWS WHERE "
        + _owner_filter("OWNER")
        + _in_clause("OWNER", owner_count)
        + " ORDER BY OWNER, VIEW_NAME"
    )


def source(owner_count: int) -> str:
    return (
        "SELECT OWNER, NAME, TYPE, LINE, TEXT FROM ALL_SOURCE "
        "WHERE TYPE IN ('PROCEDURE', 'FUNCTION', 'PACKAGE BODY') AND "
        + _owner_filter("OWNER")
        + _in_clause("OWNER", owner_count)
        + " ORDER BY OWNER, NAME, TYPE, LINE"
    )


def dependencies(owner_count: int) -> str:
    return (
        "SELECT OWNER, NAME, TYPE, REFERENCED_OWNER, REFERENCED_NAME, REFERENCED_LINK_NAME "
        "FROM ALL_DEPENDENCIES "
        "WHERE TYPE IN ('VIEW', 'PROCEDURE', 'FUNCTION', 'PACKAGE BODY') "
        "AND REFERENCED_TYPE IN ('TABLE', 'VIEW', 'PROCEDURE', 'FUNCTION', 'PACKAGE', "
        "'SYNONYM') AND "
        + _owner_filter("OWNER")
        + _in_clause("OWNER", owner_count)
        + " ORDER BY OWNER, NAME, REFERENCED_OWNER, REFERENCED_NAME"
    )
