"""Read-only MySQL / MariaDB catalog reader (PyMySQL, an optional extra).

Only the constant SELECTs in ``mysql_queries.py`` run, after ``SET SESSION TRANSACTION READ
ONLY`` and a ``max_execution_time`` (``max_statement_time`` on MariaDB). TLS is on and verified
by default. The password is never logged and never part of an error message.
"""

from __future__ import annotations

import ssl
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Any

from noesis_lineage.catalog import mysql_queries as q
from noesis_lineage.catalog.drivers import load_driver
from noesis_lineage.catalog.source import (
    CatalogData,
    CatalogError,
    ColumnRow,
    ForeignKeyRow,
    ModuleRow,
    ObjectRow,
    RowCountRow,
    TooManyObjectsError,
)

CONNECT_TIMEOUT_SECONDS = 15
ConnectFn = Callable[..., Any]


@dataclass(frozen=True, slots=True)
class MysqlConnectionSettings:
    host: str
    database: str
    port: int = 3306
    user: str | None = None
    password: str | None = None
    timeout: int = 30
    tls: bool = True
    trust_server_certificate: bool = False


def _text(value: object) -> str | None:
    if value is None:
        return None
    return value.decode("utf-8", "replace") if isinstance(value, bytes | bytearray) else str(value)


def _s(value: object) -> str:
    return _text(value) or ""


def _tls_context(settings: MysqlConnectionSettings) -> ssl.SSLContext | None:
    if not settings.tls:
        return None
    ctx = ssl.create_default_context()
    if settings.trust_server_certificate:
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
    return ctx


def _quote(name: str) -> str:
    return "`" + name.replace("`", "``") + "`"


def routine_definition(
    schema: str,
    name: str,
    kind: str,
    returns: str | None,
    body: str,
    params: Sequence[tuple[str, str, str]] = (),
) -> str:
    """The ``CREATE`` text the parser reads. ``information_schema`` holds only the body;
    ``params`` are ``(mode, name, type)`` rows of ``information_schema.PARAMETERS``."""
    head = f"CREATE {'PROCEDURE' if kind.upper() == 'PROCEDURE' else 'FUNCTION'} "
    ret = f" RETURNS {returns}" if kind.upper() != "PROCEDURE" and returns else ""
    sig = ", ".join(f"{mode or 'IN'} {_quote(pname)} {ptype}" for mode, pname, ptype in params)
    return f"{head}{_quote(schema)}.{_quote(name)}({sig}){ret}\n{body}"


class MysqlCatalogSource:
    def __init__(
        self,
        settings: MysqlConnectionSettings,
        *,
        connect: ConnectFn | None = None,
    ) -> None:
        self._settings = settings
        self._connect = connect

    def _open(self) -> Any:
        connect = self._connect
        if connect is None:
            connect = load_driver("mysql").connect
        if not self._settings.user:
            raise CatalogError("MySQL scan requires --user (or NOESIS_MYSQL_USER).")
        try:
            conn = connect(
                host=self._settings.host,
                port=self._settings.port,
                user=self._settings.user,
                password=self._settings.password or "",
                database=self._settings.database,
                connect_timeout=CONNECT_TIMEOUT_SECONDS,
                read_timeout=max(CONNECT_TIMEOUT_SECONDS, self._settings.timeout),
                ssl=_tls_context(self._settings),
                autocommit=True,
            )
        except Exception as exc:  # driver text can echo credentials
            raise CatalogError(
                f"Could not connect to MySQL {self._settings.host!r}:{self._settings.port} "
                f"({type(exc).__name__}). Check host, port, credentials and TLS "
                "(--sslmode disable, --trust-server-certificate)."
            ) from None
        return conn

    def read(self, *, schemas: Sequence[str], row_counts: bool, max_objects: int) -> CatalogData:
        conn = self._open()
        try:
            cur = conn.cursor()

            def fetch(sql: str, params: Sequence[Any] = (), *, rows: bool = True) -> list[Any]:
                try:
                    cur.execute(sql, tuple(params)) if params else cur.execute(sql)
                    return list(cur.fetchall()) if rows else []
                except Exception as exc:
                    raise CatalogError(
                        f"A MySQL catalog query failed ({type(exc).__name__}). Check the "
                        "login's SELECT access to information_schema and --timeout."
                    ) from None

            fetch(q.SET_READ_ONLY, rows=False)
            version = _s(fetch(q.VERSION)[0][0])
            fetch(
                q.set_timeout(mariadb="mariadb" in version.lower(), seconds=self._settings.timeout),
                rows=False,
            )
            db_name = _text(fetch(q.DB_NAME)[0][0]) or self._settings.database
            data = CatalogData(server_version=version, database_name=db_name, dialect="mysql")
            data.default_schema = db_name

            data.objects = [ObjectRow(_s(r[0]), _s(r[1]), _s(r[2])) for r in fetch(q.OBJECTS)]
            if len(data.objects) > max_objects:
                raise TooManyObjectsError(
                    f"The database has {len(data.objects)} objects, more than --max-objects "
                    f"({max_objects}). Narrow the scan with --schema or raise the limit."
                )
            data.columns = [
                ColumnRow(_s(r[0]), _s(r[1]), _s(r[2]), _s(r[3]), _s(r[4]).upper() == "YES")
                for r in fetch(q.COLUMNS)
            ]
            fk: dict[tuple[str, str, str, str, str], list[str]] = {}
            for r in fetch(q.FOREIGN_KEYS):
                key = (_s(r[0]), _s(r[1]), _s(r[2]), _s(r[3]), _s(r[4]))
                fk.setdefault(key, []).append(_s(r[5]))
            data.foreign_keys = [ForeignKeyRow(*k, tuple(cols)) for k, cols in fk.items()]

            wanted = list(schemas)
            for r in fetch(q.views(len(wanted)), wanted):
                body = _text(r[2])
                definition = (
                    None
                    if not body
                    else f"CREATE VIEW {_quote(_s(r[0]))}.{_quote(_s(r[1]))} AS {body}"
                )
                data.modules.append(ModuleRow(_s(r[0]), _s(r[1]), definition))
            routine_params: dict[tuple[str, str], list[tuple[str, str, str]]] = {}
            for r in fetch(q.PARAMETERS):
                routine_params.setdefault((_s(r[0]), _s(r[1])), []).append(
                    (_s(r[2]).upper(), _s(r[3]), _s(r[4]))
                )
            for r in fetch(q.routines(len(wanted)), wanted):
                body = _text(r[4])  # NULL: no privilege, or an external routine
                definition = (
                    routine_definition(
                        _s(r[0]),
                        _s(r[1]),
                        _s(r[2]),
                        _text(r[3]),
                        body,
                        routine_params.get((_s(r[0]), _s(r[1])), ()),
                    )
                    if body
                    else None
                )
                data.modules.append(ModuleRow(_s(r[0]), _s(r[1]), definition))
            if row_counts:
                data.row_counts = [
                    RowCountRow(_s(r[0]), _s(r[1]), int(r[2])) for r in fetch(q.ROW_COUNTS)
                ]
            return data
        finally:
            conn.close()
