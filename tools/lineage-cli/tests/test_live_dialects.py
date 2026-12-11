"""Live tests against real MySQL, Oracle and Snowflake instances.

No instance exists (decision D10), so these are skipped by default: the gate records them as
"not run (no instance)". Run with ``uv run pytest -m live_mysql`` (or ``live_oracle`` /
``live_snowflake``) and the NOESIS_<DIALECT>_* variables set; values are never printed.
"""

from __future__ import annotations

import os

import pytest

from noesis_lineage.catalog.mysql import MysqlCatalogSource, MysqlConnectionSettings
from noesis_lineage.catalog.oracle import OracleCatalogSource, OracleConnectionSettings
from noesis_lineage.catalog.snowflake import SnowflakeCatalogSource, SnowflakeConnectionSettings
from noesis_lineage.graph import GraphOptions
from noesis_lineage.scan import ScanSettings, run_scan
from noesis_lineage.validate import validate_graph


def _need(*names: str) -> dict[str, str]:
    values = {n: os.environ.get(n, "") for n in names}
    if not all(values.values()):
        pytest.skip(f"set {', '.join(names)}")
    return values


@pytest.mark.live_mysql
def test_live_mysql_scan_is_valid() -> None:
    v = _need(
        "NOESIS_MYSQL_SERVER", "NOESIS_MYSQL_DATABASE", "NOESIS_MYSQL_USER", "NOESIS_MYSQL_PASSWORD"
    )
    source = MysqlCatalogSource(
        MysqlConnectionSettings(
            v["NOESIS_MYSQL_SERVER"],
            v["NOESIS_MYSQL_DATABASE"],
            user=v["NOESIS_MYSQL_USER"],
            password=v["NOESIS_MYSQL_PASSWORD"],
        )
    )
    result = run_scan(source, ScanSettings(GraphOptions(dialect="mysql")))
    validate_graph(result.graph)


@pytest.mark.live_oracle
def test_live_oracle_scan_is_valid() -> None:
    v = _need(
        "NOESIS_ORACLE_SERVER",
        "NOESIS_ORACLE_DATABASE",
        "NOESIS_ORACLE_USER",
        "NOESIS_ORACLE_PASSWORD",
    )
    source = OracleCatalogSource(
        OracleConnectionSettings(
            v["NOESIS_ORACLE_SERVER"],
            v["NOESIS_ORACLE_DATABASE"],
            user=v["NOESIS_ORACLE_USER"],
            password=v["NOESIS_ORACLE_PASSWORD"],
        )
    )
    result = run_scan(source, ScanSettings(GraphOptions(dialect="oracle")))
    validate_graph(result.graph)


@pytest.mark.live_snowflake
def test_live_snowflake_scan_is_valid() -> None:
    v = _need(
        "NOESIS_SNOWFLAKE_ACCOUNT",
        "NOESIS_SNOWFLAKE_DATABASE",
        "NOESIS_SNOWFLAKE_USER",
        "NOESIS_SNOWFLAKE_PASSWORD",
        "NOESIS_SNOWFLAKE_WAREHOUSE",
        "NOESIS_SNOWFLAKE_ROLE",
    )
    source = SnowflakeCatalogSource(
        SnowflakeConnectionSettings(
            v["NOESIS_SNOWFLAKE_ACCOUNT"],
            v["NOESIS_SNOWFLAKE_DATABASE"],
            user=v["NOESIS_SNOWFLAKE_USER"],
            password=v["NOESIS_SNOWFLAKE_PASSWORD"],
            warehouse=v["NOESIS_SNOWFLAKE_WAREHOUSE"],
            role=v["NOESIS_SNOWFLAKE_ROLE"],
        )
    )
    result = run_scan(source, ScanSettings(GraphOptions(dialect="snowflake")))
    validate_graph(result.graph)
