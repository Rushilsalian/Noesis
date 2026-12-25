"""Read-only SQL Server catalog reader (pyodbc).

Only the constant SELECTs in ``queries.py`` run, plus ``SET LOCK_TIMEOUT``. Schema filters are
bound parameters. The password is never logged and never part of an error message.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Any

from noesis_lineage.catalog import queries
from noesis_lineage.catalog.drivers import load_driver
from noesis_lineage.catalog.source import (
    DEFAULT_TIMEOUT_SECONDS,
    CatalogData,
    CatalogError,
    ColumnRow,
    DependencyRow,
    ForeignKeyRow,
    ModuleRow,
    ObjectRow,
    RowCountRow,
    SynonymRow,
    TriggerRow,
    check_object_limit,
)

CONNECT_TIMEOUT_SECONDS = 15
DRIVER_PREFERENCE = ("ODBC Driver 18 for SQL Server", "ODBC Driver 17 for SQL Server")

ConnectFn = Callable[..., Any]


@dataclass(frozen=True, slots=True)
class ConnectionSettings:
    server: str
    database: str
    auth: str = "sql"  # sql | windows | entra
    user: str | None = None
    password: str | None = None
    timeout: int = DEFAULT_TIMEOUT_SECONDS
    trust_server_certificate: bool = False


def _escape(value: str) -> str:
    return "{" + value.replace("}", "}}") + "}"


def choose_driver(available: Sequence[str]) -> str:
    for name in DRIVER_PREFERENCE:
        if name in available:
            return name
    raise CatalogError(
        "No supported ODBC driver found. Install 'ODBC Driver 18 for SQL Server' "
        "(or 17) from Microsoft."
    )


def build_connection_string(settings: ConnectionSettings, driver: str) -> str:
    parts = [
        f"DRIVER={{{driver}}}",
        f"SERVER={_escape(settings.server)}",
        f"DATABASE={_escape(settings.database)}",
        "ApplicationIntent=ReadOnly",
        "Encrypt=yes",
        f"TrustServerCertificate={'yes' if settings.trust_server_certificate else 'no'}",
    ]
    if settings.auth == "windows":
        parts.append("Trusted_Connection=yes")
    elif settings.auth == "entra":
        parts.append("Authentication=ActiveDirectoryInteractive")
        if settings.user:
            parts.append(f"UID={_escape(settings.user)}")
    elif settings.auth == "sql":
        if not settings.user or settings.password is None:
            raise CatalogError("SQL authentication needs a user and a password.")
        parts.append(f"UID={_escape(settings.user)}")
        parts.append(f"PWD={_escape(settings.password)}")
    else:
        raise CatalogError(f"Unknown auth mode: {settings.auth!r}")
    return ";".join(parts)


LOGIN_FAILED_SQLSTATE = "28000"
LOGIN_FAILED_ERROR = "(18456)"


def is_login_failure(exc: BaseException) -> bool:
    """True for SQL Server error 18456 (SQLSTATE 28000). Driver text is inspected, never shown."""
    args = getattr(exc, "args", ())
    if args and args[0] == LOGIN_FAILED_SQLSTATE:
        return True
    return any(isinstance(a, str) and LOGIN_FAILED_ERROR in a for a in args)


def is_timeout(exc: BaseException) -> bool:
    """SQLSTATE HYT00 / HYT01: the query ran past ``conn.timeout``."""
    args: tuple[object, ...] = getattr(exc, "args", ())
    return bool(args) and args[0] in {"HYT00", "HYT01"}


def login_failed_message(settings: ConnectionSettings) -> str:
    who = f"login {settings.user!r}" if settings.user else "the login"
    message = (
        f"SQL Server refused {who} on {settings.server!r} (error 18456). "
        "Check that the server name matches SSMS and that the login can open "
        f"database {settings.database!r}."
    )
    if settings.auth == "sql":
        message += (
            " If you pasted the password into the hidden prompt, it may have changed: set "
            "NOESIS_MSSQL_PASSWORD in this terminal instead and run the scan again "
            '(PowerShell: $env:NOESIS_MSSQL_PASSWORD = Read-Host "Password"; '
            'cmd.exe: set /p "NOESIS_MSSQL_PASSWORD=Password: "; '
            "macOS/Linux: read -rs NOESIS_MSSQL_PASSWORD; export NOESIS_MSSQL_PASSWORD)."
        )
    return message


def format_type(name: str, max_length: int, precision: int, scale: int) -> str:
    lowered = name.lower()
    if lowered in {"nvarchar", "nchar"}:
        return f"{lowered}(max)" if max_length == -1 else f"{lowered}({max_length // 2})"
    if lowered in {"varchar", "char", "varbinary", "binary"}:
        return f"{lowered}(max)" if max_length == -1 else f"{lowered}({max_length})"
    if lowered in {"decimal", "numeric"}:
        return f"{lowered}({precision},{scale})"
    if lowered in {"datetime2", "datetimeoffset", "time"}:
        return f"{lowered}({scale})"
    return lowered


def trigger_row(r: Sequence[Any]) -> TriggerRow:
    counts = {"insert": r[6], "update": r[7], "delete": r[8]}
    return TriggerRow(
        schema=r[0],
        name=r[2],
        parent_schema=r[0],
        parent_name=r[1],
        timing="instead_of" if r[4] else "after",
        events=tuple(e for e, count in counts.items() if count),
        enabled=not r[5],
        definition=_text(r[9]),
        language="clr" if str(r[3]).strip() == "TA" else None,
    )


def _text(value: object) -> str | None:
    return None if value is None else str(value)


class MssqlCatalogSource:
    def __init__(self, settings: ConnectionSettings, *, connect: ConnectFn | None = None) -> None:
        self._settings = settings
        self._connect = connect

    def _open(self) -> Any:
        connect = self._connect
        driver = DRIVER_PREFERENCE[0]
        if connect is None:
            pyodbc = load_driver("tsql")  # optional extra, imported lazily (decision D6)

            connect = pyodbc.connect
            driver = choose_driver(pyodbc.drivers())
        conn_str = build_connection_string(self._settings, driver)
        try:
            conn = connect(conn_str, timeout=CONNECT_TIMEOUT_SECONDS, autocommit=True)
        except Exception as exc:  # driver errors can echo the connection string; drop the text
            if is_login_failure(exc):
                raise CatalogError(login_failed_message(self._settings)) from None
            raise CatalogError(
                f"Could not connect to {self._settings.server!r} ({type(exc).__name__}). "
                "Check the server name, credentials and that the ODBC driver trusts the "
                "server certificate (--trust-server-certificate for local dev servers)."
            ) from None
        conn.timeout = self._settings.timeout
        return conn

    def read(self, *, schemas: Sequence[str], row_counts: bool, max_objects: int) -> CatalogData:
        conn = self._open()
        try:
            cur = conn.cursor()

            def fetch(sql: str, params: Sequence[str] = (), *, rows: bool = True) -> list[Any]:
                try:
                    if params:
                        cur.execute(sql, *params)
                    else:
                        cur.execute(sql)
                    return list(cur.fetchall()) if rows else []
                except Exception as exc:  # driver text can echo SQL, names or credentials
                    if is_timeout(exc):
                        raise CatalogError(
                            f"A catalog query took longer than --timeout "
                            f"({self._settings.timeout} s). Raise --timeout for a large database."
                        ) from None
                    raise CatalogError(
                        f"A catalog query failed ({type(exc).__name__}). Check the login's "
                        "VIEW DEFINITION permission and the --timeout value."
                    ) from None

            fetch(queries.SET_LOCK_TIMEOUT, rows=False)
            version = str(fetch(queries.VERSION)[0][0])
            db_name = str(fetch(queries.DB_NAME)[0][0])
            data = CatalogData(server_version=version, database_name=db_name)

            data.objects = [ObjectRow(r[0], r[1], r[2].strip()) for r in fetch(queries.OBJECTS)]
            check_object_limit(data.objects, schemas, max_objects, what="database")
            data.columns = [
                ColumnRow(r[0], r[1], r[2], format_type(r[3], r[4], r[5], r[6]), bool(r[7]))
                for r in fetch(queries.COLUMNS)
            ]
            data.synonyms = [SynonymRow(r[0], r[1], r[2]) for r in fetch(queries.SYNONYMS)]

            fk_columns: dict[tuple[str, str, str, str, str], list[str]] = {}
            for r in fetch(queries.FOREIGN_KEYS):
                fk_columns.setdefault((r[0], r[1], r[2], r[3], r[4]), []).append(r[5])
            data.foreign_keys = [
                ForeignKeyRow(k[0], k[1], k[2], k[3], k[4], tuple(cols))
                for k, cols in fk_columns.items()
            ]

            data.modules = [
                ModuleRow(r[0], r[1], _text(r[2]))
                for r in fetch(queries.modules(len(schemas)), schemas)
            ]
            try:
                rows = fetch(queries.triggers(len(schemas)), schemas)
                data.triggers = [trigger_row(r) for r in rows]
            except CatalogError:  # the rest of the graph is still worth having
                data.warnings.append(
                    "triggers could not be read; what they write is missing from the graph"
                )
            data.dependencies = [
                DependencyRow(r[0], r[1], _text(r[2]), _text(r[3]), _text(r[4]), r[5])
                for r in fetch(queries.dependencies(len(schemas)), schemas)
            ]
            if row_counts:
                data.row_counts = [
                    RowCountRow(r[0], r[1], int(r[2])) for r in fetch(queries.ROW_COUNTS)
                ]
            return data
        finally:
            conn.close()
