"""Read-only Snowflake catalog reader (snowflake-connector-python, an optional extra).

Snowflake cannot make a session read-only, so the reader sets ``STATEMENT_TIMEOUT_IN_SECONDS``,
runs only constant SELECTs (plus ``SHOW IMPORTED KEYS``) and warns on stderr that the role should
hold nothing beyond USAGE and SELECT. Only SQL and Snowflake Scripting bodies are parsed; the
definition of a JavaScript, Python, Java or Scala routine is kept with its language so that it is
reported as ``unsupported_language``.

``--account`` names the account (``--server`` is accepted as a synonym).
"""

from __future__ import annotations

import sys
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Any

from noesis_lineage.catalog import snowflake_queries as q
from noesis_lineage.catalog.drivers import load_driver
from noesis_lineage.catalog.source import (
    DEFAULT_TIMEOUT_SECONDS,
    CatalogData,
    CatalogError,
    ColumnRow,
    ModuleRow,
    NodeNote,
    ObjectRow,
    RowCountRow,
    check_object_limit,
    foreign_key_rows,
    primary_key_rows,
)

CONNECT_TIMEOUT_SECONDS = 15
READ_ONLY_WARNING = (
    "warning: Snowflake cannot make a session read-only. Use a role that has only USAGE and "
    "SELECT; noesis-lineage runs nothing but SELECT, SHOW and ALTER SESSION SET "
    "STATEMENT_TIMEOUT_IN_SECONDS."
)
ConnectFn = Callable[..., Any]


@dataclass(frozen=True, slots=True)
class SnowflakeConnectionSettings:
    account: str
    database: str
    user: str | None = None
    password: str | None = None
    warehouse: str | None = None
    role: str | None = None
    timeout: int = DEFAULT_TIMEOUT_SECONDS


def _s(value: object) -> str:
    return "" if value is None else str(value)


def _quote(name: str) -> str:
    return '"' + name.replace('"', '""') + '"'


def _literal(body: str) -> str:
    if "$$" not in body:
        return f"$${body}$$"
    return "'" + body.replace("\\", "\\\\").replace("'", "''") + "'"


def format_type(name: str, length: object, precision: object, scale: object) -> str:
    lowered = name.lower()
    if lowered in {"number", "decimal", "numeric"} and precision is not None:
        return f"number({precision},{scale or 0})"
    if lowered in {"text", "varchar", "char"} and length:
        return f"varchar({length})"
    return lowered


def routine_definition(
    kind: str, schema: str, name: str, signature: str, returns: str, language: str, body: str
) -> str:
    args = signature if signature.startswith("(") else f"({signature})"
    ret = f" RETURNS {returns}" if returns else ""
    lang = language or "SQL"
    return (
        f"CREATE {kind} {_quote(schema)}.{_quote(name)}{args}{ret} LANGUAGE {lang} "
        f"AS {_literal(body)}"
    )


class SnowflakeCatalogSource:
    def __init__(
        self,
        settings: SnowflakeConnectionSettings,
        *,
        connect: ConnectFn | None = None,
        warn: Callable[[str], None] | None = None,
    ) -> None:
        self._settings = settings
        self._connect = connect
        self._warn = warn or (lambda text: print(text, file=sys.stderr))

    def _open(self) -> Any:
        connect = self._connect
        if connect is None:
            connect = load_driver("snowflake").connect
        s = self._settings
        if not s.user:
            raise CatalogError("Snowflake scan requires --user (or NOESIS_SNOWFLAKE_USER).")
        if not s.warehouse or not s.role:
            raise CatalogError(
                "Snowflake scan requires --warehouse and --role (or NOESIS_SNOWFLAKE_WAREHOUSE "
                "and NOESIS_SNOWFLAKE_ROLE)."
            )
        try:
            return connect(
                account=s.account,
                user=s.user,
                password=s.password or "",
                database=s.database,
                warehouse=s.warehouse,
                role=s.role,
                login_timeout=CONNECT_TIMEOUT_SECONDS,
                network_timeout=max(CONNECT_TIMEOUT_SECONDS, s.timeout),
                application="noesis-lineage",
            )
        except Exception as exc:  # driver text can echo credentials
            raise CatalogError(
                f"Could not connect to Snowflake account {s.account!r} ({type(exc).__name__}). "
                "Check the account, credentials, warehouse and role."
            ) from None

    def read(self, *, schemas: Sequence[str], row_counts: bool, max_objects: int) -> CatalogData:
        self._warn(READ_ONLY_WARNING)
        conn = self._open()
        try:
            cur = conn.cursor()

            def fetch(sql: str, params: Sequence[Any] = (), *, rows: bool = True) -> list[Any]:
                try:
                    if params:
                        cur.execute(sql, tuple(params))
                    else:
                        cur.execute(sql)
                    return list(cur.fetchall()) if rows else []
                except Exception as exc:
                    raise CatalogError(
                        f"A Snowflake catalog query failed ({type(exc).__name__}). Check the "
                        "role's USAGE on the database and schemas, and --timeout."
                    ) from None

            fetch(q.set_timeout(self._settings.timeout), rows=False)
            version = _s(fetch(q.VERSION)[0][0])
            db_name = _s(fetch(q.DB_NAME)[0][0]) or self._settings.database
            data = CatalogData(server_version=version, database_name=db_name, dialect="snowflake")

            data.objects = [ObjectRow(_s(r[0]), _s(r[1]), _s(r[2])) for r in fetch(q.OBJECTS)]
            check_object_limit(data.objects, schemas, max_objects, what="database")
            data.columns = [
                ColumnRow(
                    _s(r[0]),
                    _s(r[1]),
                    _s(r[2]),
                    format_type(_s(r[3]), r[4], r[5], r[6]),
                    _s(r[7]).upper() == "YES",
                )
                for r in fetch(q.COLUMNS)
            ]
            self._read_foreign_keys(data, cur)
            self._read_primary_keys(data, cur)

            wanted = [s.upper() for s in schemas]
            for r in fetch(q.views(len(wanted)), wanted):
                body = _s(r[2]).strip()
                data.modules.append(ModuleRow(_s(r[0]), _s(r[1]), body or None))
            for kind, query in (
                ("FUNCTION", q.functions(len(wanted))),
                ("PROCEDURE", q.procedures(len(wanted))),
            ):
                seen: dict[tuple[str, str], int] = {}
                for r in fetch(query, wanted):
                    key = (_s(r[0]), _s(r[1]))
                    seen[key] = seen.get(key, 0) + 1
                    if seen[key] > 1:  # overloads share one node id; only the first is parsed
                        continue
                    body = _s(r[5])
                    definition = (
                        routine_definition(kind, key[0], key[1], _s(r[2]), _s(r[3]), _s(r[4]), body)
                        if body
                        else None
                    )
                    data.modules.append(ModuleRow(key[0], key[1], definition))
                for key, count in seen.items():
                    if count > 1:
                        data.notes[(key[0].lower(), key[1].lower())] = NodeNote(
                            issues=(
                                (
                                    "unsupported_statement",
                                    f"{count - 1} overload(s) of this routine were not analysed",
                                    None,
                                ),
                            )
                        )
            if row_counts:
                data.row_counts = [
                    RowCountRow(_s(r[0]), _s(r[1]), int(r[2])) for r in fetch(q.ROW_COUNTS)
                ]
            return data
        finally:
            conn.close()

    def _read_foreign_keys(self, data: CatalogData, cur: Any) -> None:
        """``SHOW IMPORTED KEYS``: pk_schema(2), pk_table(3), pk_column(4), fk_schema(6),
        fk_table(7), fk_column(8), key_sequence(9), fk_name(12).
        A failure is reported, not fatal."""
        try:
            cur.execute(q.FOREIGN_KEYS)
            rows = sorted(cur.fetchall(), key=lambda r: (_s(r[12]), int(r[9] or 0)))
        except Exception as exc:
            self._warn(f"warning: foreign keys were not read ({type(exc).__name__})")
            return
        data.foreign_keys = foreign_key_rows(
            [_s(r[i]) for i in (12, 6, 7, 2, 3, 8, 4)] for r in rows
        )

    def _read_primary_keys(self, data: CatalogData, cur: Any) -> None:
        """``SHOW PRIMARY KEYS``: schema(2), table(3), column(4), key_sequence(5)."""
        try:
            cur.execute(q.PRIMARY_KEYS)
            rows = sorted(cur.fetchall(), key=lambda r: (_s(r[2]), _s(r[3]), int(r[5] or 0)))
        except Exception as exc:
            self._warn(f"warning: primary keys were not read ({type(exc).__name__})")
            return
        data.primary_keys = primary_key_rows([_s(r[i]) for i in (2, 3, 4)] for r in rows)
