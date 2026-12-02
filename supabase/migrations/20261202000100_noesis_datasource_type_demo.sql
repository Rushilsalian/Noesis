-- Phase 2 (docs/specs/embed-core.md section 5): built-in demo datasource type.
-- Own file: a new enum value cannot be used in the transaction that adds it,
-- so 20261202000200 (which references 'demo' in a check and an index) runs after this commits.
alter type public.noesis_datasource_type add value if not exists 'demo';
