# Phase 6.3 Handoff — BigQuery, Snowflake, & ClickHouse Connectors

- **Date:** 2026-12-05
- **Feature:** 6.3 — Additional Data Warehouse Connectors (`docs/specs/warehouse-connectors.md`)
- **Status:** COMPLETE (migration pushed on `Rushil-dev`, SQL compilation/dialect/connector/UI unit tests, lint, typecheck, and `check:string-sql` pass)
- **Latest migration applied:** `20261206000200_noesis_datasource_types_cloud.sql` (20/20)

## 1. What Was Built
- **Database Migration (`20261206000200_noesis_datasource_types_cloud.sql`):** Extended Postgres enum `noesis_datasource_type` with `'bigquery'`, `'snowflake'`, and `'clickhouse'`.
- **Shared Contracts (`packages/shared/src/datasource.ts`):** Added `BigQueryConfig`, `SnowflakeConfig`, and `ClickHouseConfig` to `DatasourceConfig`, extended `DatasourceType`, and expanded `DatasourceSecret.password` max to 16 KB for GCP Service Account JSON keys.
- **Query Engine (`packages/query-engine`):**
  - Compiler dialects (`dialects.ts`): `BigQueryQueryCompiler` (`@p0` named parameters, backtick identifiers, `DATE_TRUNC`), `SnowflakeQueryCompiler` (`:1` positional bindings, `DATE_TRUNC`, `ILIKE`), and `ClickHouseQueryCompiler` (`{p0:Type}` HTTP bindings, `toStartOf*` grains, `ilike`).
  - Pure-HTTPS connectors (`connectors/bigquery.ts`, `snowflake.ts`, `clickhouse.ts`): Google OAuth2 RS256 JWT + BigQuery `queries` API, Snowflake SQL REST API v2, and ClickHouse HTTP JSONCompact (`readonly=1`), plus SSRF pinning (`resolvePinnedHost`), bound `INFORMATION_SCHEMA` / `system.columns` introspection, `tenantColumnTypeMatches`, and read-only DDL probes (`checkReadOnly`).
- **Console UI (`apps/web/components/console/`):** Dynamic datasource creation forms & safe detail headers for BigQuery, Snowflake, and ClickHouse (`datasource-logic.ts`, `datasource-form.tsx`, `datasource-detail.tsx`).

## 2. Verification Summary
- `pnpm vitest run packages/query-engine`: `19` files passed | `4` skipped (`776` passed | `20` skipped; skipped = live MSSQL/perf tests).
- `pnpm vitest run apps/web/components/console/datasource-logic.test.ts`: `7/7` passed.
- `pnpm lint`, `pnpm typecheck`, `pnpm check:string-sql`, `pnpm check:no-hex` (`0` findings), `pnpm check:migrations` (`20` files, `0` errors): all passed.

## 3. Start Here (Next Feature)
- **Feature 6.4:** Column-level lineage and impact analysis ("what breaks if I change this column?") across `tools/lineage-cli` and `packages/lineage-viewer`.

