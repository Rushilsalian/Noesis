# Spec: BigQuery, Snowflake, & ClickHouse Connectors (Feature 6.3)

- **Phase:** 6 (Growth) — Feature 6.3 (`prompts/phase-6-growth.md`)
- **Status:** Approved (autonomous sequential execution authorized)
- **Product:** Noesis Embed (`packages/shared`, `packages/query-engine`, `apps/web`)

---

## 1. Objective
Add read-only analytics warehouse support for **Google BigQuery**, **Snowflake**, and **ClickHouse** using Node.js HTTPS REST transports and `node:crypto` (zero heavy native/C++ drivers), keeping strict SSRF guards, bound query parameters, read-only user verification, and dataset introspection intact.

---

## 2. Database Migration (`supabase/migrations/20261206000200_noesis_datasource_types_cloud.sql`)
Extend Postgres enum `public.noesis_datasource_type` safely using `ALTER TYPE ... ADD VALUE IF NOT EXISTS` for `'bigquery'`, `'snowflake'`, and `'clickhouse'` (additive, zero existing row/trigger impact; `noesis_datasources` RLS unchanged).

---

## 3. Contracts (`packages/shared/src/datasource.ts`)
Extend `DatasourceType` (`'postgres' | 'mysql' | 'mssql' | 'bigquery' | 'snowflake' | 'clickhouse' | 'demo'`) and `DatasourceConfig` discriminated union:
- `BigQueryConfig`: `{ type: 'bigquery', projectId, dataset, location? }` (write-only `secret.password` holds Google service account JSON credentials).
- `SnowflakeConfig`: `{ type: 'snowflake', host, database, schema, warehouse, user, role? }` (write-only `secret.password` holds Snowflake PAT / programmatic token).
- `ClickHouseConfig`: `{ type: 'clickhouse', host, port (default 8443), database, user, ssl }`.

---

## 4. Query Engine Compiler, Dialects & Connectors (`packages/query-engine`)
- **`Dialect` (`types.ts`):** `'postgres' | 'mysql' | 'mssql' | 'bigquery' | 'snowflake' | 'clickhouse'`.
- **SQL Compilation (`compiler/dialects.ts`):**
  - `bigquery`: backtick identifiers, `@p0, @p1, ...` named bindings passed in BigQuery `queryParameters`, `TIMESTAMP_TRUNC` / `DATE_TRUNC` grains, `LOWER(CAST(col AS STRING)) LIKE LOWER(@pN)`.
  - `snowflake`: double-quoted identifiers, `:1, :2, ...` positional bindings passed in Snowflake SQL API v2 `bindings`, `DATE_TRUNC` grains, `ILIKE`.
  - `clickhouse`: double-quoted identifiers, `{p0:String}` / `{p0:Int64}` / `?` HTTP query params (`param_p0`), `toStartOfDay` / `toMonday` / `toStartOfMonth` / `toStartOfQuarter` / `toStartOfYear` grains, `positionCaseInsensitive` / `ilike`.
- **HTTPS Connectors (`connectors/bigquery.ts`, `connectors/snowflake.ts`, `connectors/clickhouse.ts`):**
  - SSRF check (`resolvePinnedHost`) runs on Snowflake and ClickHouse custom hosts; BigQuery connects strictly to `oauth2.googleapis.com` and `bigquery.googleapis.com`.
  - Read-only checks (`readonly/check.ts` + `verdict.ts`) fail closed if DDL probes succeed or write grants/settings are detected.
  - Introspection (`introspect/introspect.ts`) adds bound `INFORMATION_SCHEMA` / `system.columns` queries for all 3 engines.
- **Console UI (`apps/web/components/console/`):** Update `datasource-logic.ts` and `datasource-form.tsx` so users can configure BigQuery, Snowflake, and ClickHouse datasources cleanly.

