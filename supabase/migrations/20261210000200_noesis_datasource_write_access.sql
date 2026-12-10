-- Owner-accepted write-capable logins for SQL datasources.
--
-- By default a datasource whose login can write stays in status 'error' (datasource_not_read_only).
-- When an admin/owner explicitly accepts write access, the datasource may become active anyway;
-- every query still runs in a transaction that cannot persist writes (postgres/mysql READ ONLY,
-- mssql always rolled back). The acknowledgement is cleared whenever config or secret changes
-- (application-enforced) and is recorded in noesis_audit_log.
alter table public.noesis_datasources
  add column write_access_accepted boolean not null default false;

-- Only SQL dialects whose connectors wrap queries in non-persisting transactions may accept it.
alter table public.noesis_datasources
  add constraint noesis_datasources_write_access_type_chk
  check (not write_access_accepted or type in ('postgres', 'mysql', 'mssql'));

comment on column public.noesis_datasources.write_access_accepted is
  'Admin/owner accepted that the login may hold write permissions; queries still run in non-persisting transactions.';
