"""Lazy loading of the optional database drivers.

Every driver is an extra (``noesis-lineage[mssql]`` and so on), so nothing here imports one at
module level. A missing driver is a :class:`DriverMissingError` (``scan`` exits 2) carrying the
command that installs it.
"""

from __future__ import annotations

import importlib
from types import ModuleType

from noesis_lineage.catalog.source import DriverMissingError

# dialect -> (import name, extra, label used in the message)
DRIVERS: dict[str, tuple[str, str, str]] = {
    "tsql": ("pyodbc", "mssql", "SQL Server"),
    "mysql": ("pymysql", "mysql", "MySQL"),
    "oracle": ("oracledb", "oracle", "Oracle"),
    "snowflake": ("snowflake.connector", "snowflake", "Snowflake"),
}


def missing_driver_message(label: str, extra: str) -> str:
    return (
        f"{label} scanning needs the {extra} extra: "
        f"uvx --from 'noesis-lineage[{extra}]' noesis-lineage scan …"
    )


def load_driver(dialect: str) -> ModuleType:
    module, extra, label = DRIVERS[dialect]
    try:
        return importlib.import_module(module)
    except ImportError:
        raise DriverMissingError(missing_driver_message(label, extra)) from None
