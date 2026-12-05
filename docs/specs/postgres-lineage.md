# Feature 6.5 Spec: Lineage for PostgreSQL Functions and Views

**Status:** Approved (Phase 6 Autonomous Execution)  
**Target package:** `tools/lineage-cli` (`noesis_lineage`)

---

## 1. Goal & Scope

Add first-class PostgreSQL scanning and SQL/PLpgSQL lineage extraction to `noesis-lineage` alongside SQL Server (`tsql`), producing standard Schema v1 `lineage.json` graphs (tables, views, materialized views, SQL/PLpgSQL functions, procedures, foreign keys, object dependencies, rules, and column-level lineage edges).

---

## 2. CLI Surface

Extend `noesis-lineage scan` with `--dialect` (default `tsql` for backwards compatibility):

```text
noesis-lineage scan --dialect postgres --server localhost --port 5432 --database appdb --user readonly -o lineage.json
```

Options:
- `--dialect [tsql|postgres]` (default `tsql`)
- `--port` (default `5432` when `--dialect postgres`)
- `--sslmode` (default `prefer` or `require`; `NOESIS_PG_USER` / `NOESIS_PG_PASSWORD` env fallback so secrets are never passed on argv)
- Existing `--schema`, `--include-sql`, `--include-names`, `--row-counts`, `--max-objects`, `--dump-catalog`, `-o/--output` all apply identically.

---

## 3. Read-Only PostgreSQL Catalog Reader (`catalog/postgres.py` + `catalog/pg_queries.py`)

Uses pure-Python PostgreSQL wire protocol (`pg8000.dbapi`) lazily imported inside `PostgresCatalogSource.read()` (maintaining zero network/HTTP imports in `noesis_lineage` and zero new OS ODBC dependencies).

Safety guardrails:
- Session setup: `SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY`, `SET statement_timeout = <ms>`
- Bound schema parameter arrays (`$1` / `%s` — no interpolated identifiers/literals)
- Constant SQL queries over `pg_catalog` / `information_schema`:
  1. Server version (`SELECT version()`)
  2. Objects: `pg_class` + `pg_namespace` (`relkind IN ('r','p','v','m')` -> `U`/`V`) + `pg_proc` + `pg_language` (`prokind IN ('f','p')`, filtering out system schemas `pg_catalog`, `information_schema`, `pg_toast`)
  3. Columns: `pg_attribute` + `format_type(atttypid, atttypmod)` + `attnotnull`
  4. Row counts: `reltuples::bigint` from `pg_class` (estimated, fast, zero table locks)
  5. Modules: `pg_get_viewdef(c.oid, true)` for views/materialized views (`v`, `m`) and `pg_get_functiondef(p.oid)` for `sql` / `plpgsql` functions & procedures
  6. Dependencies: `pg_depend` + `pg_rewrite` mapping view/function dependencies for `dependency_fallback`
  7. Foreign keys: `pg_constraint` (`contype = 'f'`)

---

## 4. Dialect-Aware Resolution, Splitting & AST Extraction

1. **Default Schema (`parse/resolve.py`):**
   - `Resolver(..., default_schema="public" if dialect == "postgres" else "dbo")`
   - `SYSTEM_SCHEMAS` includes `"pg_catalog"`, `"pg_toast"` in addition to `"sys"`, `"information_schema"`.
2. **Postgres Header & PL/pgSQL Splitter (`parse/pg_splitter.py`):**
   - Tokenizes with `sqlglot.dialects.postgres.Postgres.Tokenizer`.
   - Handles both bare view definitions (`SELECT ...` / `WITH ...` returned by `pg_get_viewdef`) and `CREATE [OR REPLACE] [MATERIALIZED] VIEW|FUNCTION|PROCEDURE ... AS $tag$ ... $tag$` / `AS '...'` definitions.
   - Extracts dollar-quoted bodies (`$$...$$`, `$function$...$function$`, `$body$...$body$`) cleanly.
   - Detects `RETURNS TABLE(...)` / `RETURNS SETOF ...` as table-returning functions (`target_self = True` on `RETURN QUERY SELECT` or top-level SQL `SELECT`).
   - Splits PL/pgSQL `DECLARE ... BEGIN ... END` blocks cleanly into executable SQL statements, unwrapping `RETURN QUERY <dml>`, capturing `PERFORM <fn()>` as function calls, flagging `EXECUTE` dynamic SQL with `dynamic_sql` issues, and tracking `CREATE TEMP TABLE ... AS SELECT ...` temp relations.
3. **AST Parsing (`parse/statements.py` + `parse/columns.py` + `parse/module.py`):**
   - Pass `dialect="postgres"` through `sqlglot.parse_one(..., dialect=dialect)` and `.sql(dialect=dialect)`.
   - Extract scalar & table function calls (`Anonymous` / `exp.Func` matching catalog `function` nodes) as `calls` edges.
   - Extract `columnEdges` for Postgres views, materialized views, `LANGUAGE sql` functions, `RETURNS TABLE` PL/pgSQL `RETURN QUERY SELECT ...` functions, `INSERT ... SELECT`, and `UPDATE ... FROM`.

---

## 5. Verification Plan
- Unit tests in `tools/lineage-cli/tests/test_postgres_lineage.py` using mocked/snapshot Postgres views, materialized views, SQL functions, and PL/pgSQL functions (verifying nodes, `reads`/`writes`/`calls`, `columnEdges`, schema validation, and CLI `--dialect postgres` wiring via monkeypatched source).
- Full `uv run --directory tools/lineage-cli pytest -q`, `mypy src`, and `ruff check src tests`.

