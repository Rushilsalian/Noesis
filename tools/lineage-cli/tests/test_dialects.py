"""M5 dialects: MySQL/MariaDB, Oracle, Snowflake and ANSI.

There are no live instances (decision D10), so coverage comes from hand-made catalog snapshots
under ``tests/fixtures/<dialect>/`` with golden ``lineage.json`` files, fake connections for the
readers, and ``scan-files`` on small sources. Live tests are in ``test_live_dialects.py``.
"""

from __future__ import annotations

import json
import ssl
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from typer.testing import CliRunner

from conftest import FIXTURES
from noesis_lineage import cli as cli_module
from noesis_lineage.catalog import mssql, mysql, oracle, snowflake
from noesis_lineage.catalog import mysql_queries as mq
from noesis_lineage.catalog import oracle_queries as oq
from noesis_lineage.catalog import snowflake_queries as sq
from noesis_lineage.catalog.drivers import DRIVERS
from noesis_lineage.catalog.snapshot import SnapshotCatalogSource
from noesis_lineage.catalog.source import (
    CatalogData,
    CatalogError,
    DriverMissingError,
    ModuleRow,
    ObjectRow,
    TooManyObjectsError,
)
from noesis_lineage.cli import app
from noesis_lineage.graph import GraphOptions
from noesis_lineage.parse.mysql_splitter import split_mysql_script
from noesis_lineage.parse.plsql_splitter import split_package_body, split_plsql_script
from noesis_lineage.parse.proc_splitter import split_script_blocks
from noesis_lineage.scan import build_graph
from noesis_lineage.scandbt import scan_dbt
from noesis_lineage.scanfiles import scan_files
from noesis_lineage.validate import validate_graph

NOW = datetime(2026, 12, 1, 12, 0, 0, tzinfo=UTC)
runner = CliRunner()
DIALECTS = ["mysql", "oracle", "snowflake"]
Log = list[tuple[str, tuple[Any, ...]]]


def _graph(dialect: str) -> dict[str, Any]:
    data = SnapshotCatalogSource([FIXTURES / dialect / "catalog.json"]).read(
        schemas=[], row_counts=False, max_objects=100_000
    )
    return build_graph(data, dialect=dialect, options=GraphOptions(), now=NOW).graph


def _edges(graph: dict[str, Any]) -> set[str]:
    return {e["id"] for e in graph["edges"]}


# -- golden files and coverage ------------------------------------------------------------------
@pytest.mark.parametrize("dialect", DIALECTS)
def test_golden_matches_fresh_scan_and_validates(dialect: str) -> None:
    graph = _graph(dialect)
    validate_graph(graph)
    golden = json.loads((FIXTURES / dialect / "lineage.json").read_text(encoding="utf-8"))
    assert graph == golden
    assert graph["meta"]["dialect"] == dialect


@pytest.mark.parametrize("dialect", DIALECTS)
def test_fixture_has_at_least_15_modules_and_80_percent_ok(dialect: str) -> None:
    summary = _graph(dialect)["meta"]["parseSummary"]
    total = sum(summary.values())
    assert total >= 15
    assert summary["ok"] / total >= 0.8


@pytest.mark.parametrize("dialect", DIALECTS)
def test_non_ok_modules_say_why(dialect: str) -> None:
    for node in _graph(dialect)["nodes"]:
        if node.get("parseStatus") in {"partial", "failed"}:
            assert node["parseIssues"], node["id"]


def test_mysql_lineage_details() -> None:
    graph = _graph("mysql")
    edges = _edges(graph)
    nodes = {n["id"]: n for n in graph["nodes"]}
    assert "writes:[shop].[sp_refresh_daily_sales]->[shop].[daily_sales]" in edges
    assert "reads:[shop].[orders]->[shop].[sp_refresh_daily_sales]" in edges
    assert "calls:[shop].[sp_nightly]->[shop].[sp_refresh_daily_sales]" in edges
    assert "reads:[shop].[orders]->[shop].[sp_close_order]" in edges  # inside IF EXISTS (...)
    assert "reads:[shop].[products]->[shop].[sp_restock]" in edges  # DECLARE ... CURSOR FOR
    assert "fk:[shop].[orders]->[shop].[customers]" in edges
    assert "reads:[shop].[order_items]->[shop].[fn_order_total]" in edges
    dynamic = nodes["[shop].[sp_dynamic_report]"]
    assert dynamic["parseStatus"] == "partial"
    assert dynamic["parseIssues"][0]["code"] == "dynamic_sql"
    hidden = nodes["[shop].[sp_encrypted_admin]"]
    assert hidden["parseIssues"][0]["code"] == "definition_unavailable"
    assert hidden["parseStatus"] == "failed"


def test_oracle_package_procedures_are_separate_modules() -> None:
    graph = _graph("oracle")
    edges = _edges(graph)
    nodes = {n["id"]: n for n in graph["nodes"]}
    assert {
        "[sales].[order_pkg.log_action]",
        "[sales].[order_pkg.place_order]",
        "[sales].[order_pkg.open_orders]",
        "[sales].[order_pkg.cancel_order]",
    } <= set(nodes)
    assert "[sales].[order_pkg]" not in nodes
    assert "writes:[sales].[order_pkg.log_action]->[sales].[audit_log]" in edges
    assert "calls:[sales].[order_pkg.place_order]->[sales].[order_pkg.log_action]" in edges
    assert "calls:[sales].[close_order]->[sales].[order_pkg.log_action]" in edges  # pkg.proc
    assert "calls:[sales].[nightly_batch]->[sales].[refresh_daily_sales]" in edges  # bare call
    assert "reads:[sales].[orders]->[sales].[v_vip_orders]" in edges  # WITH READ ONLY view
    assert nodes["[sales].[order_pkg.cancel_order]"]["parseStatus"] == "ok"  # local subprogram
    assert nodes["[sales].[dynamic_purge]"]["parseStatus"] == "partial"
    # the literal EXECUTE IMMEDIATE is parsed; the concatenated one is dynamic
    assert "writes:[sales].[dynamic_purge]->[sales].[audit_log]" in edges


def test_snowflake_lineage_and_language_gate() -> None:
    graph = _graph("snowflake")
    edges = _edges(graph)
    nodes = {n["id"]: n for n in graph["nodes"]}
    assert "calls:[sales].[sp_nightly]->[sales].[sp_archive_old_orders]" in edges
    assert "reads:[sales].[customers]->[sales].[sp_vip_report]" in edges  # RESULTSET DEFAULT
    assert "reads:[sales].[customers]->[sales].[sp_loop_customers]" in edges  # CURSOR FOR
    assert "writes:[sales].[sp_nightly]->[sales].[audit_log]" in edges  # literal EXECUTE IMMEDIATE
    assert "reads:[sales].[order_items]->[sales].[fn_order_total]" in edges  # SQL UDF expression
    js = nodes["[sales].[sp_js_cleanup]"]
    assert js["parseStatus"] == "failed"
    assert js["parseIssues"][0]["code"] == "unsupported_language"
    assert nodes["[sales].[sp_dynamic_purge]"]["parseStatus"] == "partial"


# -- drivers are optional ---------------------------------------------------------------------
BLOCKED = ("pyodbc", "pymysql", "oracledb", "snowflake", "snowflake.connector", "pg8000")


def _block(monkeypatch: pytest.MonkeyPatch, *names: str) -> None:
    for name in names:
        monkeypatch.setitem(sys.modules, name, None)  # makes `import name` raise ImportError


def test_missing_pyodbc_gives_the_install_the_extra_message(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _block(monkeypatch, "pyodbc")
    source = mssql.MssqlCatalogSource(mssql.ConnectionSettings("s", "d", user="u", password="p"))
    with pytest.raises(DriverMissingError) as info:
        source.read(schemas=[], row_counts=False, max_objects=5)
    assert info.value.code == "driver_missing"
    assert str(info.value) == (
        "SQL Server scanning needs the mssql extra: "
        "uvx --from 'noesis-lineage[mssql]' noesis-lineage scan …"
    )


class _FakeOdbcError(Exception):
    """Shaped like pyodbc.Error: (sqlstate, driver message)."""


_LOGIN_FAILED = _FakeOdbcError(
    "28000",
    "[28000] [Microsoft][ODBC Driver 18 for SQL Server][SQL Server]Login failed for user 'u'. "
    "(18456) (SQLDriverConnect) PWD=s3cret",
)


@pytest.mark.parametrize("exc", [_LOGIN_FAILED, _FakeOdbcError("HY000", "Login failed. (18456)")])
def test_mssql_login_failure_points_at_the_password_variable(exc: Exception) -> None:
    def connect(*_a: object, **_k: object) -> object:
        raise exc

    settings = mssql.ConnectionSettings("10.0.0.5,1433", "Sales", user="u", password="s3cret")
    with pytest.raises(CatalogError) as info:
        mssql.MssqlCatalogSource(settings, connect=connect).read(
            schemas=[], row_counts=False, max_objects=5
        )
    message = str(info.value)
    assert "error 18456" in message
    assert "NOESIS_MSSQL_PASSWORD" in message
    assert "'10.0.0.5,1433'" in message and "'Sales'" in message
    assert "s3cret" not in message and "SQLDriverConnect" not in message


def test_mssql_login_failure_with_windows_auth_does_not_mention_the_password() -> None:
    def connect(*_a: object, **_k: object) -> object:
        raise _LOGIN_FAILED

    settings = mssql.ConnectionSettings("s", "d", auth="windows")
    with pytest.raises(CatalogError) as info:
        mssql.MssqlCatalogSource(settings, connect=connect).read(
            schemas=[], row_counts=False, max_objects=5
        )
    assert "error 18456" in str(info.value)
    assert "NOESIS_MSSQL_PASSWORD" not in str(info.value)


def test_mssql_other_connect_errors_keep_the_generic_message() -> None:
    def connect(*_a: object, **_k: object) -> object:
        raise _FakeOdbcError("08001", "TCP Provider: timeout PWD=s3cret")

    settings = mssql.ConnectionSettings("s", "d", user="u", password="s3cret")
    with pytest.raises(CatalogError) as info:
        mssql.MssqlCatalogSource(settings, connect=connect).read(
            schemas=[], row_counts=False, max_objects=5
        )
    assert str(info.value).startswith("Could not connect to 's' (_FakeOdbcError)")
    assert "s3cret" not in str(info.value)


@pytest.mark.parametrize(
    ("dialect", "module", "extra", "label", "prefix"),
    [
        ("tsql", "pyodbc", "mssql", "SQL Server", "MSSQL"),
        ("mysql", "pymysql", "mysql", "MySQL", "MYSQL"),
        ("oracle", "oracledb", "oracle", "Oracle", "ORACLE"),
        ("snowflake", "snowflake", "snowflake", "Snowflake", "SNOWFLAKE"),
    ],
)
def test_scan_exits_2_when_the_driver_is_missing(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    dialect: str,
    module: str,
    extra: str,
    label: str,
    prefix: str,
) -> None:
    _block(monkeypatch, module, "snowflake.connector")
    monkeypatch.setenv(f"NOESIS_{prefix}_PASSWORD", "x")
    out = tmp_path / "o.json"
    args = ["scan", "--dialect", dialect, "--database", "d", "--user", "u", "-o", str(out)]
    if dialect == "snowflake":
        args += ["--account", "acct", "--warehouse", "wh", "--role", "ro"]
    else:
        args += ["--server", "host"]
    result = runner.invoke(app, args)
    assert result.exit_code == 2, result.output
    assert f"{label} scanning needs the {extra} extra: " in result.output
    assert f"uvx --from 'noesis-lineage[{extra}]' noesis-lineage scan" in result.output
    assert not out.exists()
    assert DRIVERS[dialect][1] == extra


@pytest.mark.parametrize("dialect", DIALECTS)
def test_build_graph_runs_with_every_driver_blocked(
    monkeypatch: pytest.MonkeyPatch, dialect: str
) -> None:
    _block(monkeypatch, *BLOCKED)
    assert _graph(dialect)["meta"]["parseSummary"]["ok"] > 0


def test_pg8000_stays_in_the_core_install_and_pyodbc_does_not() -> None:
    text = (Path(__file__).parent.parent / "pyproject.toml").read_text(encoding="utf-8")
    core = text.split("dependencies = [", 1)[1].split("]", 1)[0]
    assert "pg8000" in core and "pyodbc" not in core
    extras = text.split("[project.optional-dependencies]", 1)[1].split("[project.urls]", 1)[0]
    for name in ("pyodbc", "PyMySQL", "oracledb", "snowflake-connector-python"):
        assert name in extras


# -- readers over fake connections ------------------------------------------------------------
class FakeCursor:
    def __init__(self, log: Log, rows: dict[str, list[Any]]) -> None:
        self.log, self.rows = log, rows
        self._result: list[Any] = []

    def execute(self, sql: str, params: Any = ()) -> None:
        self.log.append((sql, tuple(params)))
        self._result = self.rows.get(sql, [])

    def fetchall(self) -> list[Any]:
        return self._result


class FakeConn:
    def __init__(self, log: Log, rows: dict[str, list[Any]]) -> None:
        self.log, self.rows = log, rows
        self.closed = False
        self.call_timeout = 0

    def cursor(self) -> FakeCursor:
        return FakeCursor(self.log, self.rows)

    def close(self) -> None:
        self.closed = True


def test_mysql_reader_is_read_only_bounded_and_parameterised() -> None:
    log: Log = []
    kwargs: dict[str, Any] = {}
    sch = "x'; DROP TABLE y;--"
    rows = {
        mq.VERSION: [("8.0.36",)],
        mq.DB_NAME: [("shop",)],
        mq.OBJECTS: [("shop", "t", "U"), ("shop", "p", "P")],
        mq.COLUMNS: [("shop", "t", "id", "int", "NO")],
        mq.FOREIGN_KEYS: [
            ("fk", "shop", "t", "shop", "t", "a", "ra"),
            ("fk", "shop", "t", "shop", "t", "b", "rb"),
        ],
        mq.views(2): [("shop", "v", "select 1 from `shop`.`t`")],
        mq.routines(2): [
            ("shop", "p", "PROCEDURE", None, "BEGIN SELECT 1; END"),
            ("shop", "q", "PROCEDURE", None, None),
        ],
    }

    def connect(**kw: Any) -> FakeConn:
        kwargs.update(kw)
        return FakeConn(log, rows)

    settings = mysql.MysqlConnectionSettings("h", "shop", user="u", password="pw", timeout=7)
    data = mysql.MysqlCatalogSource(settings, connect=connect).read(
        schemas=["shop", sch], row_counts=False, max_objects=10
    )
    sql = [s for s, _ in log]
    assert sql[0] == "SET SESSION TRANSACTION READ ONLY"
    assert sql[2] == "SET SESSION max_execution_time = 7000"
    assert all(s.startswith(("SELECT", "SET SESSION")) for s in sql)
    assert all("DROP" not in s for s in sql)
    module_sql, params = next((s, p) for s, p in log if "information_schema.VIEWS" in s)
    assert module_sql.count("%s") == 2 and params == ("shop", sch)
    assert isinstance(kwargs["ssl"], ssl.SSLContext) and kwargs["ssl"].check_hostname
    assert kwargs["autocommit"] is True and kwargs["connect_timeout"] == 15
    assert data.foreign_keys[0].columns == ("a", "b")
    assert data.foreign_keys[0].ref_columns == ("ra", "rb")
    assert data.modules[0].definition == "CREATE VIEW `shop`.`v` AS select 1 from `shop`.`t`"
    assert data.modules[1].definition is not None
    assert data.modules[2].definition is None  # NULL routine body: definition_unavailable
    assert data.dialect == "mysql"


def test_mysql_reader_mariadb_timeout_cap_and_tls_off() -> None:
    log: Log = []
    kwargs: dict[str, Any] = {}
    rows = {
        mq.VERSION: [("10.11.6-MariaDB",)],
        mq.DB_NAME: [("d",)],
        mq.OBJECTS: [("d", "a", "U")] * 4,
    }

    def connect(**kw: Any) -> FakeConn:
        kwargs.update(kw)
        return FakeConn(log, rows)

    settings = mysql.MysqlConnectionSettings("h", "d", user="u", password="p", timeout=9, tls=False)
    with pytest.raises(TooManyObjectsError):
        mysql.MysqlCatalogSource(settings, connect=connect).read(
            schemas=[], row_counts=False, max_objects=2
        )
    assert ("SET SESSION max_statement_time = 9", ()) in log
    assert kwargs["ssl"] is None


def test_oracle_reader_is_read_only_bounded_and_splits_packages() -> None:
    log: Log = []
    kwargs: dict[str, Any] = {}
    conns: list[FakeConn] = []
    pkg = [
        "PACKAGE BODY pk AS\n",
        "  PROCEDURE a IS BEGIN INSERT INTO t VALUES (1); END a;\n",
        "  FUNCTION b RETURN NUMBER IS BEGIN RETURN 1; END b;\n",
        "END pk;\n",
    ]
    rows = {
        oq.VERSION: [("19.0.0.0.0",)],
        oq.DB_NAME: [("ORCL",)],
        oq.CURRENT_SCHEMA: [("APP",)],
        oq.OBJECTS: [("APP", "T", "U"), ("APP", "P1", "P")],
        oq.COLUMNS: [
            ("APP", "T", "ID", "NUMBER", 22, 10, 0, "N"),
            ("APP", "T", "N", "VARCHAR2", 40, None, None, "Y"),
        ],
        oq.views(1): [("APP", "V", "SELECT id FROM t")],
        oq.source(1): [("APP", "P1", "PROCEDURE", 1, "PROCEDURE p1 IS BEGIN NULL; END;\n")]
        + [("APP", "PK", "PACKAGE BODY", i + 1, line) for i, line in enumerate(pkg)],
        oq.dependencies(1): [("APP", "PK", "PACKAGE BODY", "APP", "T", None)],
    }

    def connect(**kw: Any) -> FakeConn:
        kwargs.update(kw)
        conns.append(FakeConn(log, rows))
        return conns[0]

    settings = oracle.OracleConnectionSettings("h", "svc", user="u", password="pw", timeout=11)
    data = oracle.OracleCatalogSource(settings, connect=connect).read(
        schemas=["app"], row_counts=False, max_objects=10
    )
    sql = [s for s, _ in log]
    assert sql[0] == "SET TRANSACTION READ ONLY"
    assert all(s.startswith(("SELECT", "SET TRANSACTION")) for s in sql)
    assert conns[0].call_timeout == 11_000 and conns[0].closed
    assert kwargs["dsn"] == "tcps://h:1521/svc"
    assert next(p for s, p in log if s == oq.views(1)) == ("APP",)  # bound, upper-cased
    assert [c.data_type for c in data.columns] == ["number(10,0)", "varchar2(40)"]
    assert data.modules[0].definition == 'CREATE VIEW "APP"."V" AS SELECT id FROM t'
    names = {o.name for o in data.objects}
    assert {"PK.A", "PK.B"} <= names and "PK" not in names
    assert {m.name for m in data.modules} >= {"PK.A", "PK.B", "P1"}
    assert {d.referencing_name for d in data.dependencies} == {"PK.A", "PK.B"}
    assert data.dialect == "oracle" and data.default_schema == "APP"


def test_oracle_reader_cap_tcp_and_hidden_errors() -> None:
    rows = {
        oq.VERSION: [("19",)],
        oq.DB_NAME: [("D",)],
        oq.CURRENT_SCHEMA: [("A",)],
        oq.OBJECTS: [("A", f"T{i}", "U") for i in range(5)],
    }
    settings = oracle.OracleConnectionSettings("h", "svc", user="u", password="pw", tls=False)
    seen: dict[str, Any] = {}

    def connect(**kw: Any) -> FakeConn:
        seen.update(kw)
        return FakeConn([], rows)

    with pytest.raises(TooManyObjectsError):
        oracle.OracleCatalogSource(settings, connect=connect).read(
            schemas=[], row_counts=False, max_objects=2
        )
    assert seen["dsn"].startswith("tcp://")

    def boom(**_kw: Any) -> None:
        raise RuntimeError("password=pw leaked")

    with pytest.raises(CatalogError) as info:
        oracle.OracleCatalogSource(settings, connect=boom).read(
            schemas=[], row_counts=False, max_objects=2
        )
    assert "pw" not in str(info.value)


def test_snowflake_reader_sets_timeout_warns_and_bounds_schemas() -> None:
    log: Log = []
    warnings: list[str] = []
    kwargs: dict[str, Any] = {}
    rows = {
        sq.VERSION: [("8.40.1",)],
        sq.DB_NAME: [("ANALYTICS",)],
        sq.OBJECTS: [("S", "T", "U"), ("S", "V", "V"), ("S", "F", "FN"), ("S", "P", "P")],
        sq.COLUMNS: [("S", "T", "ID", "NUMBER", None, 38, 0, "NO")],
        sq.FOREIGN_KEYS: [],
        sq.views(1): [("S", "V", "create or replace view S.V as select id from S.T")],
        sq.functions(1): [("S", "F", "(A NUMBER)", "NUMBER", "SQL", "a * 2")],
        sq.procedures(1): [
            ("S", "P", "()", "VARCHAR", "SQL", "BEGIN RETURN 'x'; END;"),
            ("S", "P", "(A NUMBER)", "VARCHAR", "SQL", "BEGIN RETURN 'y'; END;"),
        ],
    }

    def connect(**kw: Any) -> FakeConn:
        kwargs.update(kw)
        return FakeConn(log, rows)

    settings = snowflake.SnowflakeConnectionSettings(
        "acct", "ANALYTICS", user="u", password="pw", warehouse="wh", role="ro", timeout=13
    )
    source = snowflake.SnowflakeCatalogSource(settings, connect=connect, warn=warnings.append)
    data = source.read(schemas=["s"], row_counts=False, max_objects=10)
    assert warnings and "USAGE" in warnings[0] and "read-only" in warnings[0]
    sql = [s for s, _ in log]
    assert sql[0] == "ALTER SESSION SET STATEMENT_TIMEOUT_IN_SECONDS = 13"
    assert all(s.startswith(("SELECT", "SHOW", "ALTER SESSION SET STATEMENT_TIMEOUT")) for s in sql)
    assert next(p for s, p in log if s == sq.views(1)) == ("S",)
    assert kwargs["role"] == "ro" and kwargs["warehouse"] == "wh"
    assert kwargs["database"] == "ANALYTICS"
    defs = {m.name: m.definition for m in data.modules}
    assert defs["F"] is not None and "LANGUAGE SQL AS $$a * 2$$" in defs["F"]
    assert defs["P"] is not None and "'y'" not in defs["P"]  # only the first overload is parsed
    assert data.notes[("s", "p")].issues[0][0] == "unsupported_statement"
    assert data.dialect == "snowflake"


def test_snowflake_reader_requires_role_and_warehouse() -> None:
    settings = snowflake.SnowflakeConnectionSettings("a", "d", user="u", password="p")
    source = snowflake.SnowflakeCatalogSource(
        settings, connect=lambda **_: None, warn=lambda _: None
    )
    with pytest.raises(CatalogError, match="--warehouse and --role"):
        source.read(schemas=[], row_counts=False, max_objects=1)


# -- CLI wiring --------------------------------------------------------------------------------
@pytest.mark.parametrize("dialect", DIALECTS)
def test_scan_command_runs_a_snapshot_for_each_dialect(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, dialect: str
) -> None:
    seen: dict[str, Any] = {}

    def factory(settings: Any) -> SnapshotCatalogSource:
        seen["settings"] = settings
        return SnapshotCatalogSource([FIXTURES / dialect / "catalog.json"])

    monkeypatch.setattr(cli_module, f"make_{dialect}_source", factory)
    monkeypatch.setenv(f"NOESIS_{dialect.upper()}_PASSWORD", "pw")
    monkeypatch.setenv(f"NOESIS_{dialect.upper()}_USER", "reader")
    out = tmp_path / "lineage.json"
    args = ["scan", "--dialect", dialect, "--database", "d", "-o", str(out)]
    if dialect == "snowflake":
        args += ["--server", "acct.eu-west-1", "--warehouse", "wh", "--role", "ro"]
    else:
        args += ["--server", "host"]
    result = runner.invoke(app, args)
    assert result.exit_code == 0, result.output
    graph = json.loads(out.read_bytes())
    validate_graph(graph)
    assert graph["meta"]["dialect"] == dialect
    assert seen["settings"].user == "reader" and seen["settings"].password == "pw"
    assert "pw" not in result.output
    if dialect == "snowflake":
        assert seen["settings"].account == "acct.eu-west-1"  # --server stands in for --account


def test_snowflake_needs_warehouse_and_role(monkeypatch: pytest.MonkeyPatch) -> None:
    for var in ("NOESIS_SNOWFLAKE_WAREHOUSE", "NOESIS_SNOWFLAKE_ROLE"):
        monkeypatch.delenv(var, raising=False)
    result = runner.invoke(
        app, ["scan", "--dialect", "snowflake", "--database", "d", "--account", "a", "--user", "u"]
    )
    assert result.exit_code == 2 and "--warehouse and --role" in result.output


# -- splitters -------------------------------------------------------------------------------
def test_mysql_delimiter_script_keeps_begin_end_bodies_whole() -> None:
    script = (
        "CREATE TABLE t (a INT);\n"
        "DELIMITER //\n"
        "CREATE PROCEDURE p()\nBEGIN\n  INSERT INTO t VALUES (1);\n"
        "  SELECT ';' FROM t; -- a; b\nEND//\n"
        "DELIMITER ;\n"
        "SELECT 1;\n"
    )
    parts = split_mysql_script(script)
    heads = [p[1].split("\n")[0] for p in parts]
    assert heads == ["CREATE TABLE t (a INT)", "CREATE PROCEDURE p()", "SELECT 1"]
    assert parts[1][0] == 3 and "INSERT INTO t VALUES (1);" in parts[1][1]


def test_plsql_script_splits_on_slash_and_keeps_units_whole() -> None:
    script = (
        "CREATE TABLE t (a NUMBER);\n"
        "CREATE OR REPLACE PROCEDURE p IS\nBEGIN\n  INSERT INTO t VALUES (1);\n  COMMIT;\nEND;\n/\n"
        "INSERT INTO t VALUES (2);\n"
        "BEGIN\n  DELETE FROM t;\nEND;\n/\n"
    )
    parts = [p for _, p in split_plsql_script(script)]
    assert len(parts) == 4
    assert parts[1].startswith("CREATE OR REPLACE PROCEDURE")
    assert parts[1].rstrip().endswith("END;")
    assert parts[2] == "INSERT INTO t VALUES (2)"


def test_package_body_split_skips_forward_declarations_and_nests() -> None:
    name, subs = split_package_body(
        "CREATE OR REPLACE PACKAGE BODY app.pk AS\n"
        "  PROCEDURE a(x NUMBER);\n"
        "  PROCEDURE a(x NUMBER) IS\n    PROCEDURE inner IS BEGIN NULL; END inner;\n"
        "  BEGIN inner; CASE WHEN x = 1 THEN NULL; END CASE; END a;\n"
        "  FUNCTION f RETURN NUMBER IS BEGIN RETURN CASE WHEN 1 = 1 THEN 1 END; END f;\n"
        "BEGIN NULL; END pk;\n"
    )
    assert name == ("app", "pk")
    assert [(s.name, s.kind) for s in subs] == [("a", "P"), ("f", "FN")]
    assert subs[0].text.rstrip().endswith("END a;")


def test_snowflake_script_keeps_dollar_and_begin_bodies_whole() -> None:
    script = (
        "CREATE PROCEDURE p() RETURNS INT LANGUAGE SQL AS "
        "$$ BEGIN INSERT INTO t VALUES (1); RETURN 1; END; $$;\n"
        "CREATE PROCEDURE q() RETURNS INT LANGUAGE SQL AS\nBEGIN\n  IF (1 = 1) THEN\n"
        "    DELETE FROM t;\n  END IF;\n  RETURN 1;\nEND;\n"
        "SELECT 1;\n"
    )
    parts = split_script_blocks(script, "snowflake")
    assert len(parts) == 3
    assert parts[1][1].rstrip().endswith("END")


# -- scan-files and scan-dbt --------------------------------------------------------------------
def _write(root: Path, files: dict[str, str]) -> Path:
    for rel, text in files.items():
        (root / rel).parent.mkdir(parents=True, exist_ok=True)
        (root / rel).write_bytes(text.encode("utf-8"))
    return root


def _files(root: Path, dialect: str) -> dict[str, Any]:
    graph = scan_files(root, dialect=dialect, now=NOW).graph
    validate_graph(graph)
    assert graph["meta"]["dialect"] == dialect
    return graph


def test_scan_files_mysql(tmp_path: Path) -> None:
    root = _write(
        tmp_path,
        {
            "schema.sql": "CREATE TABLE orders (id INT NOT NULL, total DECIMAL(10,2));\n"
            "CREATE TABLE audit (id INT, note VARCHAR(50));\n"
            "CREATE VIEW v_big AS SELECT id, total FROM orders WHERE total > 100;\n"
            "DELIMITER //\n"
            "CREATE PROCEDURE p_log(IN msg VARCHAR(50))\nBEGIN\n"
            "  INSERT INTO audit (note) VALUES (msg);\n"
            "  UPDATE orders SET total = 0 WHERE id IN (SELECT id FROM v_big);\nEND//\n"
            "DELIMITER ;\n",
        },
    )
    graph = _files(root, "mysql")
    nodes = {n["id"]: n for n in graph["nodes"]}
    edges = _edges(graph)
    assert nodes["[default].[p_log]"]["parseStatus"] == "ok"
    assert nodes["[default].[p_log]"]["source"]["line"] == 5
    assert "writes:[default].[p_log]->[default].[audit]" in edges
    assert "reads:[default].[orders]->[default].[v_big]" in edges


def test_scan_files_oracle(tmp_path: Path) -> None:
    root = _write(
        tmp_path,
        {
            "a.sql": "CREATE TABLE orders (id NUMBER NOT NULL, total NUMBER(10,2));\n"
            "CREATE TABLE audit_log (id NUMBER, note VARCHAR2(50));\n"
            "CREATE OR REPLACE VIEW v_big AS SELECT id, total FROM orders WHERE total > 100;\n"
            "CREATE OR REPLACE PACKAGE pk AS PROCEDURE log_it(p VARCHAR2); END pk;\n/\n"
            "CREATE OR REPLACE PACKAGE BODY pk AS\n"
            "  PROCEDURE log_it(p VARCHAR2) IS\n  BEGIN\n"
            "    INSERT INTO audit_log (note) VALUES (p);\n"
            "    FOR r IN (SELECT id FROM v_big) LOOP\n      NULL;\n    END LOOP;\n"
            "  END log_it;\nEND pk;\n/\n"
            "BEGIN\n  pk.log_it('go');\nEND;\n/\n",
        },
    )
    graph = _files(root, "oracle")
    nodes = {n["id"]: n for n in graph["nodes"]}
    edges = _edges(graph)
    assert nodes["[default].[pk.log_it]"]["parseStatus"] == "ok"
    assert "writes:[default].[pk.log_it]->[default].[audit_log]" in edges
    assert "reads:[default].[v_big]->[default].[pk.log_it]" in edges
    script = next(n for n in graph["nodes"] if n["type"] == "script")
    assert "calls:" + script["id"] + "->[default].[pk.log_it]" in edges


def test_scan_files_snowflake(tmp_path: Path) -> None:
    root = _write(
        tmp_path,
        {
            "a.sql": "CREATE OR REPLACE TABLE orders (id NUMBER NOT NULL, total NUMBER(10,2));\n"
            "CREATE OR REPLACE TRANSIENT TABLE audit (id NUMBER, note VARCHAR);\n"
            "CREATE OR REPLACE VIEW v_big AS SELECT id, total FROM orders WHERE total > 100;\n"
            "CREATE OR REPLACE PROCEDURE p_log(msg VARCHAR) RETURNS VARCHAR LANGUAGE SQL AS\n"
            "$$\nBEGIN\n  INSERT INTO audit (note) VALUES (:msg);\n  RETURN 'ok';\nEND;\n$$;\n"
            "CREATE OR REPLACE PROCEDURE p_js() RETURNS VARCHAR LANGUAGE JAVASCRIPT AS "
            "$$ return 'x'; $$;\n",
        },
    )
    graph = _files(root, "snowflake")
    nodes = {n["id"]: n for n in graph["nodes"]}
    assert nodes["[public].[p_log]"]["parseStatus"] == "ok"
    assert "writes:[public].[p_log]->[public].[audit]" in _edges(graph)
    assert nodes["[public].[p_js]"]["parseIssues"][0]["code"] == "unsupported_language"


def test_scan_files_ansi_uses_the_default_dialect(tmp_path: Path) -> None:
    root = _write(
        tmp_path,
        {
            "a.sql": "CREATE TABLE orders (id INTEGER NOT NULL, total DECIMAL(10,2));\n"
            "CREATE VIEW v_big AS SELECT id, total FROM orders WHERE total > 100;\n"
            "INSERT INTO orders (id, total) SELECT id, total FROM v_big;\n",
        },
    )
    graph = _files(root, "ansi")
    edges = _edges(graph)
    assert "reads:[public].[orders]->[public].[v_big]" in edges
    script = next(n for n in graph["nodes"] if n["type"] == "script")
    assert f"writes:{script['id']}->[public].[orders]" in edges


def test_scan_files_cli_accepts_every_dialect(tmp_path: Path) -> None:
    root = _write(tmp_path / "db", {"a.sql": "CREATE TABLE t (a INT);\nSELECT a FROM t;\n"})
    for dialect in ("mysql", "oracle", "snowflake", "ansi"):
        out = tmp_path / f"{dialect}.json"
        result = runner.invoke(app, ["scan-files", str(root), "--dialect", dialect, "-o", str(out)])
        assert result.exit_code == 0, result.output
        assert json.loads(out.read_bytes())["meta"]["dialect"] == dialect
    result = runner.invoke(app, ["scan-dbt", str(root), "--dialect", "ansi"])
    assert result.exit_code != 0  # ansi is for scan-files only


def test_scan_dbt_maps_new_adapters(tmp_path: Path) -> None:
    manifest = json.loads((FIXTURES / "dbt" / "manifest.json").read_text(encoding="utf-8"))
    cases = (
        ("mysql", "mysql"),
        ("mariadb", "mysql"),
        ("oracle", "oracle"),
        ("snowflake", "snowflake"),
    )
    for adapter, dialect in cases:
        manifest["metadata"]["adapter_type"] = adapter
        path = tmp_path / f"{adapter}.json"
        path.write_text(json.dumps(manifest), encoding="utf-8")
        result = scan_dbt(FIXTURES / "dbt" / "jaffle", manifest=path, now=NOW)
        validate_graph(result.graph)
        assert result.graph["meta"]["dialect"] == dialect
        assert not result.warnings


def test_unreadable_definitions_fail_cleanly() -> None:
    data = CatalogData(server_version="1", database_name="d", dialect="mysql")
    data.objects = [ObjectRow("d", "p", "P"), ObjectRow("d", "q", "P")]
    data.modules = [ModuleRow("d", "p", "this is not sql at all"), ModuleRow("d", "q", None)]
    graph = build_graph(data, dialect="mysql", options=GraphOptions(), now=NOW).graph
    validate_graph(graph)
    statuses = {n["id"]: n["parseStatus"] for n in graph["nodes"]}
    assert statuses == {"[d].[p]": "failed", "[d].[q]": "failed"}
