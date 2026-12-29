"""Fixed, constant catalog SELECTs. Values only ever reach SQL as bound ``?`` parameters."""

from __future__ import annotations

SET_LOCK_TIMEOUT = "SET LOCK_TIMEOUT 5000"

VERSION = "SELECT @@VERSION"
DB_NAME = "SELECT DB_NAME()"

OBJECTS = (
    "SELECT s.name, o.name, o.type "
    "FROM sys.objects AS o JOIN sys.schemas AS s ON s.schema_id = o.schema_id "
    "WHERE o.is_ms_shipped = 0 AND o.type IN ('U', 'V', 'P', 'FN', 'IF', 'TF', 'SN') "
    "ORDER BY s.name, o.name"
)

COLUMNS = (
    "SELECT s.name, o.name, c.name, COALESCE(bt.name, ut.name), c.max_length, c.precision, "
    "c.scale, c.is_nullable "
    "FROM sys.columns AS c "
    "JOIN sys.objects AS o ON o.object_id = c.object_id "
    "JOIN sys.schemas AS s ON s.schema_id = o.schema_id "
    "JOIN sys.types AS ut ON ut.user_type_id = c.user_type_id "
    "LEFT JOIN sys.types AS bt ON bt.user_type_id = c.system_type_id AND bt.is_user_defined = 0 "
    "WHERE o.is_ms_shipped = 0 AND o.type IN ('U', 'V') "
    "ORDER BY s.name, o.name, c.column_id"
)

SYNONYMS = (
    "SELECT s.name, y.name, y.base_object_name "
    "FROM sys.synonyms AS y JOIN sys.schemas AS s ON s.schema_id = y.schema_id "
    "ORDER BY s.name, y.name"
)

FOREIGN_KEYS = (
    "SELECT fk.name, ps.name, po.name, rs.name, ro.name, pc.name, rc.name "
    "FROM sys.foreign_keys AS fk "
    "JOIN sys.foreign_key_columns AS fkc ON fkc.constraint_object_id = fk.object_id "
    "JOIN sys.objects AS po ON po.object_id = fk.parent_object_id "
    "JOIN sys.schemas AS ps ON ps.schema_id = po.schema_id "
    "JOIN sys.objects AS ro ON ro.object_id = fk.referenced_object_id "
    "JOIN sys.schemas AS rs ON rs.schema_id = ro.schema_id "
    "JOIN sys.columns AS pc ON pc.object_id = fkc.parent_object_id "
    "AND pc.column_id = fkc.parent_column_id "
    "JOIN sys.columns AS rc ON rc.object_id = fkc.referenced_object_id "
    "AND rc.column_id = fkc.referenced_column_id "
    "ORDER BY fk.name, fkc.constraint_column_id"
)

PRIMARY_KEYS = (
    "SELECT s.name, o.name, c.name "
    "FROM sys.key_constraints AS kc "
    "JOIN sys.objects AS o ON o.object_id = kc.parent_object_id "
    "JOIN sys.schemas AS s ON s.schema_id = o.schema_id "
    "JOIN sys.index_columns AS ic ON ic.object_id = kc.parent_object_id "
    "AND ic.index_id = kc.unique_index_id "
    "JOIN sys.columns AS c ON c.object_id = ic.object_id AND c.column_id = ic.column_id "
    "WHERE kc.type = 'PK' AND o.type = 'U' AND o.is_ms_shipped = 0 AND ic.key_ordinal > 0 "
    "ORDER BY s.name, o.name, ic.key_ordinal"
)

ROW_COUNTS = (
    "SELECT s.name, o.name, SUM(ps.row_count) "
    "FROM sys.dm_db_partition_stats AS ps "
    "JOIN sys.objects AS o ON o.object_id = ps.object_id "
    "JOIN sys.schemas AS s ON s.schema_id = o.schema_id "
    "WHERE ps.index_id IN (0, 1) AND o.type = 'U' AND o.is_ms_shipped = 0 "
    "GROUP BY s.name, o.name ORDER BY s.name, o.name"
)

_MODULES_BASE = (
    "SELECT s.name, o.name, m.definition "
    "FROM sys.sql_modules AS m "
    "JOIN sys.objects AS o ON o.object_id = m.object_id "
    "JOIN sys.schemas AS s ON s.schema_id = o.schema_id "
    "WHERE o.is_ms_shipped = 0 AND o.type IN ('V', 'P', 'FN', 'IF', 'TF')"
)

_DEPENDENCIES_BASE = (
    "SELECT rs.name, ro.name, d.referenced_server_name, d.referenced_database_name, "
    "d.referenced_schema_name, d.referenced_entity_name "
    "FROM sys.sql_expression_dependencies AS d "
    "JOIN sys.objects AS ro ON ro.object_id = d.referencing_id "
    "JOIN sys.schemas AS rs ON rs.schema_id = ro.schema_id "
    "WHERE d.referencing_class = 1 AND ro.is_ms_shipped = 0 "
    "AND d.referenced_entity_name IS NOT NULL"
)

_TRIGGERS_BASE = (
    "SELECT s.name, o.name, t.name, t.type, t.is_instead_of_trigger, t.is_disabled, "
    "(SELECT COUNT(*) FROM sys.trigger_events AS e WHERE e.object_id = t.object_id AND e.type = 1),"
    " (SELECT COUNT(*) FROM sys.trigger_events AS e WHERE e.object_id = t.object_id AND e.type = 2)"
    ", (SELECT COUNT(*) FROM sys.trigger_events AS e "
    "WHERE e.object_id = t.object_id AND e.type = 3), m.definition "
    "FROM sys.triggers AS t "
    "JOIN sys.objects AS o ON o.object_id = t.parent_id "
    "JOIN sys.schemas AS s ON s.schema_id = o.schema_id "
    "LEFT JOIN sys.sql_modules AS m ON m.object_id = t.object_id "
    "WHERE t.parent_class = 1 AND t.is_ms_shipped = 0"
)


def _in_clause(column: str, count: int) -> str:
    """``AND column IN (?, ?, ...)``. Only the placeholder count is interpolated."""
    if count <= 0:
        return ""
    return f" AND {column} IN ({', '.join('?' * count)})"


def modules(schema_count: int) -> str:
    return _MODULES_BASE + _in_clause("s.name", schema_count) + " ORDER BY s.name, o.name"


def triggers(schema_count: int) -> str:
    """DML triggers (``parent_class = 1``); DDL and logon triggers have no parent table."""
    return _TRIGGERS_BASE + _in_clause("s.name", schema_count) + " ORDER BY s.name, t.name"


def dependencies(schema_count: int) -> str:
    return (
        _DEPENDENCIES_BASE
        + _in_clause("rs.name", schema_count)
        + " ORDER BY rs.name, ro.name, d.referenced_entity_name"
    )
