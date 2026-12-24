"""Read-only PostgreSQL catalog reader using pure-Python pg8000 wire protocol."""

from __future__ import annotations

import ssl
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Any

from noesis_lineage.catalog import pg_queries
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
from noesis_lineage.parse.triggers import pg_trigger_flags

CONNECT_TIMEOUT_SECONDS = 15

ConnectFn = Callable[..., Any]


@dataclass(frozen=True, slots=True)
class PgConnectionSettings:
    host: str
    database: str
    port: int = 5432
    user: str | None = None
    password: str | None = None
    timeout: int = DEFAULT_TIMEOUT_SECONDS
    sslmode: str = "prefer"  # disable | prefer | require


def _text(value: object) -> str | None:
    return None if value is None else str(value)


def _bracket(name: str) -> str:
    return "[" + name.replace("]", "]]") + "]"


def _is_timeout(exc: BaseException) -> bool:
    """SQLSTATE 57014 (statement_timeout) or a socket timeout. Driver text is never shown."""
    detail = exc.args[0] if exc.args else None
    return isinstance(exc, TimeoutError) or (
        isinstance(detail, dict) and detail.get("C") == "57014"
    )


def _no_ssl_support(exc: BaseException) -> bool:
    return "refuses SSL" in str(exc)


def _partition_row_counts(
    counts: list[RowCountRow], parents: dict[tuple[str, str], tuple[str, str]]
) -> list[RowCountRow]:
    """Adds the rows of each leaf partition to its topmost table."""
    totals: dict[tuple[str, str], int] = {}
    partitioned = set(parents.values())
    for r in counts:
        key = (r.schema, r.name)
        if key in partitioned:
            totals.setdefault(key, 0)  # its own estimate is often missing; use the leaves
            continue
        while key in parents:
            key = parents[key]
        totals[key] = totals.get(key, 0) + r.rows
    return [RowCountRow(s, n, rows) for (s, n), rows in totals.items() if (s, n) not in parents]


def _trigger_rows(
    rows: Sequence[Sequence[Any]], parents: dict[tuple[str, str], tuple[str, str]]
) -> list[TriggerRow]:
    """One row per table and trigger name. A partition's triggers belong to its topmost table;
    the table's own row wins over the clones, and a trigger enabled anywhere counts as enabled."""
    out: dict[tuple[str, str, str], TriggerRow] = {}
    own: set[tuple[str, str, str]] = set()
    for r in rows:
        table = (str(r[0]), str(r[1]))
        root = table
        while root in parents:
            root = parents[root]
        key = (*root, str(r[2]))
        timing, events = pg_trigger_flags(int(r[3]))
        language = str(r[7])
        row = TriggerRow(
            schema=root[0],
            name=f"{root[1]}.{r[2]}",
            parent_schema=root[0],
            parent_name=root[1],
            timing=timing,
            events=events,
            enabled=str(r[4]) != "D",
            language=None if language in {"sql", "plpgsql"} else language,
            function_schema=str(r[5]),
            function_name=str(r[6]),
            old_table=_text(r[8]),
            new_table=_text(r[9]),
        )
        if root == table:
            own.add(key)
            out[key] = row
            continue
        known = out.get(key)
        if known is None or (key not in own and row.enabled and not known.enabled):
            out[key] = row
    return list(out.values())


def _ssl_context(sslmode: str) -> ssl.SSLContext | None:
    if sslmode == "disable":
        return None
    if sslmode == "require":
        ctx = ssl.create_default_context()
        return ctx
    # 'prefer': attempt SSL when available without strict verification against dev certs
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return ctx


class PostgresCatalogSource:
    def __init__(
        self,
        settings: PgConnectionSettings,
        *,
        connect: ConnectFn | None = None,
    ) -> None:
        self._settings = settings
        self._connect = connect

    def _open(self) -> Any:
        connect = self._connect
        if connect is None:
            import pg8000.dbapi  # type: ignore[import-untyped]

            connect = pg8000.dbapi.connect
        if not self._settings.user:
            raise CatalogError("PostgreSQL scan requires --user (or NOESIS_PG_USER).")

        def dial(sslmode: str) -> Any:
            return connect(
                user=self._settings.user,
                password=self._settings.password or "",
                host=self._settings.host,
                port=self._settings.port,
                database=self._settings.database,
                # above statement_timeout, so the server reports the slow query first
                timeout=CONNECT_TIMEOUT_SECONDS + self._settings.timeout,
                ssl_context=_ssl_context(sslmode),
            )

        try:
            try:
                conn = dial(self._settings.sslmode)
            except Exception as exc:
                if self._settings.sslmode != "prefer" or not _no_ssl_support(exc):
                    raise
                conn = dial("disable")  # `prefer` allows a server without TLS
            conn.autocommit = True
            return conn
        except Exception as exc:
            raise CatalogError(
                f"Could not connect to PostgreSQL {self._settings.host!r}:{self._settings.port} "
                f"({type(exc).__name__}). Check host, port, credentials, and --sslmode."
            ) from None

    def read(
        self,
        *,
        schemas: Sequence[str],
        row_counts: bool,
        max_objects: int,
    ) -> CatalogData:
        conn = self._open()
        try:
            cur = conn.cursor()

            def fetch(
                sql: str,
                params: Sequence[Any] = (),
                *,
                rows: bool = True,
            ) -> list[Any]:
                try:
                    if params:
                        cur.execute(sql, tuple(params))
                    else:
                        cur.execute(sql)
                    return list(cur.fetchall()) if rows else []
                except Exception as exc:
                    if _is_timeout(exc):
                        raise CatalogError(
                            f"A PostgreSQL catalog query took longer than --timeout "
                            f"({self._settings.timeout} s). Raise --timeout for a large database."
                        ) from None
                    raise CatalogError(
                        f"A PostgreSQL catalog query failed ({type(exc).__name__})."
                    ) from None

            fetch(pg_queries.SET_READ_ONLY, rows=False)
            timeout_ms = max(1, int(self._settings.timeout)) * 1000
            fetch(f"SET statement_timeout = {timeout_ms}", rows=False)
            version = str(fetch(pg_queries.VERSION)[0][0])
            db_name = str(fetch(pg_queries.DB_NAME)[0][0])
            data = CatalogData(server_version=version, database_name=db_name)

            data.objects = [
                ObjectRow(str(r[0]), str(r[1]), str(r[2]).strip())
                for r in fetch(pg_queries.OBJECTS)
            ]
            check_object_limit(data.objects, schemas, max_objects, what="database")

            data.columns = [
                ColumnRow(str(r[0]), str(r[1]), str(r[2]), str(r[3]), bool(r[4]))
                for r in fetch(pg_queries.COLUMNS)
            ]

            parents: dict[tuple[str, str], tuple[str, str]] = {}
            for r in fetch(pg_queries.PARTITIONS):
                parents[(str(r[0]), str(r[1]))] = (str(r[2]), str(r[3]))
            for child in parents:
                root = child
                while root in parents:
                    root = parents[root]
                data.synonyms.append(
                    SynonymRow(child[0], child[1], ".".join(_bracket(p) for p in root))
                )

            fk_cols: dict[tuple[str, str, str, str, str], list[str]] = {}
            for r in fetch(pg_queries.FOREIGN_KEYS):
                fk_cols.setdefault(
                    (str(r[0]), str(r[1]), str(r[2]), str(r[3]), str(r[4])),
                    [],
                ).append(str(r[5]))
            data.foreign_keys = [
                ForeignKeyRow(k[0], k[1], k[2], k[3], k[4], tuple(cols))
                for k, cols in fk_cols.items()
            ]

            if schemas:
                norm_schemas = [s.lower() for s in schemas]
                mod_rows = fetch(pg_queries.MODULES_BY_SCHEMA, (norm_schemas, norm_schemas))
                dep_rows = fetch(pg_queries.DEPENDENCIES_BY_SCHEMA, (norm_schemas,))
            else:
                mod_rows = fetch(pg_queries.MODULES_ALL)
                dep_rows = fetch(pg_queries.DEPENDENCIES_ALL)

            data.modules = [ModuleRow(str(r[0]), str(r[1]), _text(r[2])) for r in mod_rows]
            data.dependencies = [
                DependencyRow(str(r[0]), str(r[1]), None, None, _text(r[2]), str(r[3]))
                for r in dep_rows
            ]

            data.triggers = _trigger_rows(fetch(pg_queries.TRIGGERS), parents)

            if row_counts:
                data.row_counts = _partition_row_counts(
                    [
                        RowCountRow(str(r[0]), str(r[1]), int(r[2]))
                        for r in fetch(pg_queries.ROW_COUNTS)
                    ],
                    parents,
                )
            return data
        finally:
            conn.close()
