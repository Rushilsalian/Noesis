"""Read-only Oracle catalog reader (python-oracledb in thin mode, an optional extra).

Only the constant SELECTs in ``oracle_queries.py`` run, after ``SET TRANSACTION READ ONLY``, with
``call_timeout`` set on the connection. TLS (``tcps``) is on by default. Package bodies are split
into one module per procedure or function, named ``[schema].[pkg.proc]``.
"""

from __future__ import annotations

import ssl
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Any

from noesis_lineage.catalog import oracle_queries as q
from noesis_lineage.catalog.drivers import load_driver
from noesis_lineage.catalog.source import (
    CatalogData,
    CatalogError,
    ColumnRow,
    DependencyRow,
    ForeignKeyRow,
    ModuleRow,
    NodeNote,
    ObjectRow,
    RowCountRow,
    SynonymRow,
    TooManyObjectsError,
)
from noesis_lineage.parse.plsql_splitter import split_package_body
from noesis_lineage.parse.splitter import SplitError

CONNECT_TIMEOUT_SECONDS = 15
ConnectFn = Callable[..., Any]


@dataclass(frozen=True, slots=True)
class OracleConnectionSettings:
    host: str
    service: str
    port: int = 1521
    user: str | None = None
    password: str | None = None
    timeout: int = 30
    tls: bool = True
    trust_server_certificate: bool = False


def _s(value: object) -> str:
    return "" if value is None else str(value)


def format_type(name: str, length: object, precision: object, scale: object) -> str:
    lowered = name.lower()
    if lowered == "number":
        if precision is None:
            return "number"
        return f"number({precision},{scale or 0})"
    if lowered in {"varchar2", "nvarchar2", "char", "nchar", "raw"} and length:
        return f"{lowered}({length})"
    return lowered


def _bracket(name: str) -> str:
    return "[" + name.replace("]", "]]") + "]"


def _quote(name: str) -> str:
    return '"' + name.replace('"', '""') + '"'


def _dsn(settings: OracleConnectionSettings) -> str:
    scheme = "tcps" if settings.tls else "tcp"
    return f"{scheme}://{settings.host}:{settings.port}/{settings.service}"


class OracleCatalogSource:
    def __init__(
        self,
        settings: OracleConnectionSettings,
        *,
        connect: ConnectFn | None = None,
    ) -> None:
        self._settings = settings
        self._connect = connect

    def _open(self) -> Any:
        connect = self._connect
        if connect is None:
            connect = load_driver("oracle").connect  # thin mode: init_oracle_client is never called
        if not self._settings.user:
            raise CatalogError("Oracle scan requires --user (or NOESIS_ORACLE_USER).")
        extra: dict[str, Any] = {}
        if self._settings.tls and self._settings.trust_server_certificate:
            ctx = ssl.create_default_context()
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE
            extra["ssl_context"] = ctx
        try:
            conn = connect(
                user=self._settings.user,
                password=self._settings.password or "",
                dsn=_dsn(self._settings),
                tcp_connect_timeout=CONNECT_TIMEOUT_SECONDS,
                **extra,
            )
        except Exception as exc:  # driver text can echo credentials
            raise CatalogError(
                f"Could not connect to Oracle {self._settings.host!r}:{self._settings.port} "
                f"({type(exc).__name__}). Check host, port, service name, credentials and TLS "
                "(--sslmode disable for a plain listener, --trust-server-certificate)."
            ) from None
        conn.call_timeout = max(1, int(self._settings.timeout)) * 1000
        return conn

    def read(self, *, schemas: Sequence[str], row_counts: bool, max_objects: int) -> CatalogData:
        conn = self._open()
        try:
            cur = conn.cursor()

            def fetch(sql: str, params: Sequence[Any] = (), *, rows: bool = True) -> list[Any]:
                try:
                    if params:
                        cur.execute(sql, list(params))
                    else:
                        cur.execute(sql)
                    return list(cur.fetchall()) if rows else []
                except Exception as exc:
                    raise CatalogError(
                        f"An Oracle catalog query failed ({type(exc).__name__}). Check the "
                        "login's SELECT access to the ALL_* views and --timeout."
                    ) from None

            fetch(q.SET_READ_ONLY, rows=False)
            version = _s(fetch(q.VERSION)[0][0])
            db_name = _s(fetch(q.DB_NAME)[0][0]) or self._settings.service
            current = _s(fetch(q.CURRENT_SCHEMA)[0][0])
            data = CatalogData(server_version=version, database_name=db_name, dialect="oracle")
            data.default_schema = current or None

            data.objects = [ObjectRow(_s(r[0]), _s(r[1]), _s(r[2])) for r in fetch(q.OBJECTS)]
            data.columns = [
                ColumnRow(
                    _s(r[0]),
                    _s(r[1]),
                    _s(r[2]),
                    format_type(_s(r[3]), r[4], r[5], r[6]),
                    _s(r[7]).upper() == "Y",
                )
                for r in fetch(q.COLUMNS)
            ]
            data.synonyms = [
                SynonymRow(
                    _s(r[0]),
                    _s(r[1]),
                    ".".join(_bracket(p) for p in (_s(r[2]), _s(r[3]))),
                )
                for r in fetch(q.SYNONYMS)
                if not r[4]
            ]
            fk: dict[tuple[str, str, str, str, str], list[str]] = {}
            for r in fetch(q.FOREIGN_KEYS):
                key = (_s(r[0]), _s(r[1]), _s(r[2]), _s(r[3]), _s(r[4]))
                fk.setdefault(key, []).append(_s(r[5]))
            data.foreign_keys = [ForeignKeyRow(*k, tuple(cols)) for k, cols in fk.items()]

            owners = [s.upper() for s in schemas]
            for r in fetch(q.views(len(owners)), owners):
                text = _s(r[2]).strip()
                definition = (
                    f"CREATE VIEW {_quote(_s(r[0]))}.{_quote(_s(r[1]))} AS {text}" if text else None
                )
                data.modules.append(ModuleRow(_s(r[0]), _s(r[1]), definition))
            self._read_source(data, fetch(q.source(len(owners)), owners))
            if len(data.objects) > max_objects:
                raise TooManyObjectsError(
                    f"The database has {len(data.objects)} objects, more than --max-objects "
                    f"({max_objects}). Narrow the scan with --schema or raise the limit."
                )
            package_members: dict[tuple[str, str], list[str]] = {}
            for o in data.objects:
                if "." in o.name:
                    pkg = o.name.split(".")[0]
                    package_members.setdefault((o.schema, pkg.upper()), []).append(o.name)
            for r in fetch(q.dependencies(len(owners)), owners):
                owner, name = _s(r[0]), _s(r[1])
                referenced = (None, None, _s(r[3]), _s(r[4]))
                link = _s(r[5]) or None
                for target in package_members.get((owner, name.upper()), [name]):
                    data.dependencies.append(
                        DependencyRow(owner, target, link, None, referenced[2], referenced[3])
                    )
            if row_counts:
                data.row_counts = [
                    RowCountRow(_s(r[0]), _s(r[1]), int(r[2])) for r in fetch(q.ROW_COUNTS)
                ]
            return data
        finally:
            conn.close()

    @staticmethod
    def _read_source(data: CatalogData, rows: list[Any]) -> None:
        """Reassemble ALL_SOURCE lines; split package bodies into one module per subprogram."""
        texts: dict[tuple[str, str, str], list[str]] = {}
        for r in rows:  # ordered by owner, name, type, line
            texts.setdefault((_s(r[0]), _s(r[1]), _s(r[2])), []).append(_s(r[4]))
        for (owner, name, kind), lines in texts.items():
            text = "".join(lines)
            if kind != "PACKAGE BODY":
                data.modules.append(ModuleRow(owner, name, f"CREATE OR REPLACE {text}"))
                continue
            try:
                _, subs = split_package_body(text)
            except SplitError:
                continue  # an unreadable package body has no nodes to attach an issue to
            merged: dict[str, tuple[str, list[str]]] = {}
            for sub in subs:
                full = f"{name}.{sub.name.upper()}"  # unquoted names are upper case
                if full in merged:
                    merged[full][1].append(sub.text)
                else:
                    merged[full] = (sub.kind, [sub.text])
            for full, (code, parts) in merged.items():
                data.objects.append(ObjectRow(owner, full, code))
                data.modules.append(ModuleRow(owner, full, "CREATE OR REPLACE " + "\n".join(parts)))
                if len(parts) > 1:
                    data.notes[(owner.lower(), full.lower())] = NodeNote(
                        issues=(
                            (
                                "unsupported_statement",
                                f"{len(parts)} overloads share this name and are analysed together",
                                None,
                            ),
                        )
                    )
