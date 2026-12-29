# Phase 6.5 Mini-Handoff — PostgreSQL Function & View Lineage

**Date:** 2026-12-05  
**Status:** COMPLETE  
**Spec:** [postgres-lineage.md](../specs/postgres-lineage.md)

---

## 1. Summary of Implementation

### Read-Only PostgreSQL Catalog Reader (`tools/lineage-cli`)
- Added `pg8000>=1.31` pure-Python Postgres driver to [pyproject.toml](../../tools/lineage-cli/pyproject.toml) (zero OS ODBC requirement, zero HTTP/network library imports so offline import guards pass).
- Created [pg_queries.py](../../tools/lineage-cli/src/noesis_lineage/catalog/pg_queries.py) with constant read-only queries against `pg_catalog.pg_class`, `pg_namespace`, `pg_attribute`, `pg_proc`, `pg_language`, `pg_constraint`, `pg_depend`/`pg_rewrite`, `pg_get_viewdef(oid, true)`, and `pg_get_functiondef(oid)` (views, materialized views, `sql`/`plpgsql` functions & procedures).
- Created [postgres.py](../../tools/lineage-cli/src/noesis_lineage/catalog/postgres.py) (`PostgresCatalogSource`, `PgConnectionSettings`) enforcing `SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY`, `SET statement_timeout`, bound schema filters, and lazy `pg8000` import.

### PostgreSQL Dialect Resolution & PL/pgSQL AST Extraction
- Updated [resolve.py](../../tools/lineage-cli/src/noesis_lineage/parse/resolve.py) with `default_schema="public"` support for Postgres and `"pg_catalog"` / `"pg_toast"` in `SYSTEM_SCHEMAS`.
- Created [pg_splitter.py](../../tools/lineage-cli/src/noesis_lineage/parse/pg_splitter.py) using `sqlglot.dialects.postgres.Postgres.Tokenizer`:
  - Parses bare `SELECT`/`WITH` view queries as well as `CREATE [OR REPLACE] [MATERIALIZED] VIEW|FUNCTION|PROCEDURE ... AS $tag$...$tag$` / `AS '...'` / `BEGIN ATOMIC`.
  - Splits `DECLARE ... BEGIN ... END` PL/pgSQL blocks, unwraps `RETURN QUERY`, converts `PERFORM fn(...)` into function-call ASTs, detects `EXECUTE` dynamic SQL, and handles `CREATE TEMP TABLE ... AS SELECT ...`.
- Updated [statements.py](../../tools/lineage-cli/src/noesis_lineage/parse/statements.py), [module.py](../../tools/lineage-cli/src/noesis_lineage/parse/module.py), [graph.py](../../tools/lineage-cli/src/noesis_lineage/graph.py), and [cli.py](../../tools/lineage-cli/src/noesis_lineage/cli.py) to support `--dialect tsql|postgres`, extract scalar/table Postgres function `calls` and `columnEdges`, and skip phantom table creation on PL/pgSQL `SELECT ... INTO scalar_var`.
- Added [test_postgres_lineage.py](../../tools/lineage-cli/tests/test_postgres_lineage.py) covering views, materialized views, `LANGUAGE sql` functions, PL/pgSQL functions, mocked read-only catalog reader, and `--dialect postgres` CLI scan.

---

## 2. Verification Results

| Check | Scope | Result |
|---|---|---|
| `uv run --directory tools/lineage-cli pytest -q` | All parser, golden, column lineage, import guard, and Postgres lineage tests | Passed (`225 passed, 2 deselected`) |
| `uv run --directory tools/lineage-cli mypy src` | Strict typecheck across 25 Python source files | Passed (`0` issues) |
| `uv run --directory tools/lineage-cli ruff check src tests` | Python lint & formatting | Passed (`All checks passed!`) |

