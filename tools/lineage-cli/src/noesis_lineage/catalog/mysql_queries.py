"""Fixed, constant MySQL / MariaDB catalog queries (``information_schema`` only).

Values reach the server only as bound ``%s`` parameters; the one thing interpolated is the
placeholder count of an ``IN`` list. The two session settings take an integer that the CLI has
already validated.
"""

from __future__ import annotations

SET_READ_ONLY = "SET SESSION TRANSACTION READ ONLY"
VERSION = "SELECT VERSION()"
DB_NAME = "SELECT DATABASE()"


def set_timeout(*, mariadb: bool, seconds: int) -> str:
    """MySQL: ``max_execution_time`` (ms, SELECT only). MariaDB: ``max_statement_time`` (s)."""
    seconds = max(1, int(seconds))
    if mariadb:
        return f"SET SESSION max_statement_time = {seconds}"
    return f"SET SESSION max_execution_time = {seconds * 1000}"


_SYSTEM = "('mysql', 'information_schema', 'performance_schema', 'sys')"

OBJECTS = (
    "SELECT TABLE_SCHEMA, TABLE_NAME, CASE TABLE_TYPE WHEN 'VIEW' THEN 'V' ELSE 'U' END "
    "FROM information_schema.TABLES "
    f"WHERE TABLE_SCHEMA NOT IN {_SYSTEM} "
    "UNION ALL "
    "SELECT ROUTINE_SCHEMA, ROUTINE_NAME, "
    "CASE ROUTINE_TYPE WHEN 'PROCEDURE' THEN 'P' ELSE 'FN' END "
    "FROM information_schema.ROUTINES "
    f"WHERE ROUTINE_SCHEMA NOT IN {_SYSTEM} "
    "ORDER BY 1, 2"
)

COLUMNS = (
    "SELECT TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE "
    "FROM information_schema.COLUMNS "
    f"WHERE TABLE_SCHEMA NOT IN {_SYSTEM} "
    "ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION"
)

FOREIGN_KEYS = (
    "SELECT CONSTRAINT_NAME, TABLE_SCHEMA, TABLE_NAME, REFERENCED_TABLE_SCHEMA, "
    "REFERENCED_TABLE_NAME, COLUMN_NAME, REFERENCED_COLUMN_NAME "
    "FROM information_schema.KEY_COLUMN_USAGE "
    "WHERE REFERENCED_TABLE_NAME IS NOT NULL "
    f"AND TABLE_SCHEMA NOT IN {_SYSTEM} "
    "ORDER BY TABLE_SCHEMA, TABLE_NAME, CONSTRAINT_NAME, ORDINAL_POSITION"
)

PRIMARY_KEYS = (
    "SELECT TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME "
    "FROM information_schema.KEY_COLUMN_USAGE "
    "WHERE CONSTRAINT_NAME = 'PRIMARY' "
    f"AND TABLE_SCHEMA NOT IN {_SYSTEM} "
    "ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION"
)

ROW_COUNTS = (
    "SELECT TABLE_SCHEMA, TABLE_NAME, COALESCE(TABLE_ROWS, 0) "
    "FROM information_schema.TABLES "
    f"WHERE TABLE_TYPE = 'BASE TABLE' AND TABLE_SCHEMA NOT IN {_SYSTEM} "
    "ORDER BY TABLE_SCHEMA, TABLE_NAME"
)


PARAMETERS = (
    "SELECT SPECIFIC_SCHEMA, SPECIFIC_NAME, COALESCE(PARAMETER_MODE, 'IN'), PARAMETER_NAME, "
    "DTD_IDENTIFIER FROM information_schema.PARAMETERS "
    f"WHERE PARAMETER_NAME IS NOT NULL AND SPECIFIC_SCHEMA NOT IN {_SYSTEM} "
    "ORDER BY SPECIFIC_SCHEMA, SPECIFIC_NAME, ORDINAL_POSITION"
)


def _in_clause(column: str, count: int) -> str:
    if count <= 0:
        return ""
    return f" AND {column} IN ({', '.join(['%s'] * count)})"


def views(schema_count: int) -> str:
    return (
        "SELECT TABLE_SCHEMA, TABLE_NAME, VIEW_DEFINITION FROM information_schema.VIEWS "
        f"WHERE TABLE_SCHEMA NOT IN {_SYSTEM}"
        + _in_clause("TABLE_SCHEMA", schema_count)
        + " ORDER BY TABLE_SCHEMA, TABLE_NAME"
    )


def routines(schema_count: int) -> str:
    return (
        "SELECT ROUTINE_SCHEMA, ROUTINE_NAME, ROUTINE_TYPE, DTD_IDENTIFIER, ROUTINE_DEFINITION "
        f"FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA NOT IN {_SYSTEM}"
        + _in_clause("ROUTINE_SCHEMA", schema_count)
        + " ORDER BY ROUTINE_SCHEMA, ROUTINE_NAME"
    )
