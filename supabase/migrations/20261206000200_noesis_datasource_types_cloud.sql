-- Phase 6.3: Add BigQuery, Snowflake, and ClickHouse to noesis_datasource_type enum.
-- Spec: docs/specs/warehouse-connectors.md.
-- Note: ALTER TYPE ... ADD VALUE cannot run inside an explicit transaction block cleanly with subsequent DML,
-- so only DDL enum additions live in this migration.

alter type public.noesis_datasource_type add value if not exists 'bigquery';
alter type public.noesis_datasource_type add value if not exists 'snowflake';
alter type public.noesis_datasource_type add value if not exists 'clickhouse';

