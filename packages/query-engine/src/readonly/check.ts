import { randomBytes } from 'node:crypto';
import type { ReadOnlyFinding } from '@noesis/shared';
import type { Row, TestSession } from '../connectors/session';
import { finding, mssqlFindings, mysqlFindings, postgresFindings } from './verdict';

/** Fixed catalog queries (no parameters, no user input). */
export const PG_ROLE_SQL =
  'select rolsuper, rolcreaterole, rolbypassrls from pg_roles where rolname = current_user';
export const PG_WRITABLE_SQL = `select exists (
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r', 'p', 'v', 'm', 'f')
    and n.nspname not in ('pg_catalog', 'information_schema')
    and n.nspname not like 'pg\\_%'
    and (has_table_privilege(c.oid, 'INSERT,UPDATE,DELETE,TRUNCATE')
      or has_any_column_privilege(c.oid, 'INSERT,UPDATE'))
) as writable`;
export const PG_SCHEMA_CREATE_SQL = `select exists (
  select 1 from pg_namespace n
  where n.nspname not in ('pg_catalog', 'information_schema')
    and n.nspname not like 'pg\\_%'
    and has_schema_privilege(n.oid, 'CREATE')
) as can_create`;

export const PG_MEMBERSHIP_SQL = `select exists (
  select 1 from pg_auth_members m
  join pg_roles r on r.oid = m.roleid
  join pg_roles me on me.oid = m.member
  where me.rolname = current_user
    and (r.rolname not like 'pg\\_%'
      or r.rolname in ('pg_execute_server_program', 'pg_write_server_files', 'pg_read_server_files'))
) as member_of_roles`;

/**
 * The four Postgres catalog checks in one round trip (each separate query costs a full
 * BEGIN/set_config/query/ROLLBACK cycle). Same predicates as the constants above.
 */
export const PG_CATALOG_SQL = `select
  r.rolsuper, r.rolcreaterole, r.rolbypassrls, (r.rolname is not null) as role_found,
  (select exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p', 'v', 'm', 'f')
      and n.nspname not in ('pg_catalog', 'information_schema')
      and n.nspname not like 'pg\\_%'
      and (has_table_privilege(c.oid, 'INSERT,UPDATE,DELETE,TRUNCATE')
        or has_any_column_privilege(c.oid, 'INSERT,UPDATE'))
  )) as writable,
  (select exists (
    select 1 from pg_namespace n
    where n.nspname not in ('pg_catalog', 'information_schema')
      and n.nspname not like 'pg\\_%'
      and has_schema_privilege(n.oid, 'CREATE')
  )) as can_create,
  (select exists (
    select 1 from pg_auth_members m
    join pg_roles r2 on r2.oid = m.roleid
    join pg_roles me on me.oid = m.member
    where me.rolname = current_user
      and (r2.rolname not like 'pg\\_%'
        or r2.rolname in ('pg_execute_server_program', 'pg_write_server_files', 'pg_read_server_files'))
  )) as member_of_roles
from (select 1) one
left join pg_roles r on r.rolname = current_user`;

export const MSSQL_ROLES_SQL = `select
  IS_SRVROLEMEMBER('sysadmin') as sysadmin,
  IS_ROLEMEMBER('db_owner') as db_owner,
  IS_ROLEMEMBER('db_datawriter') as db_datawriter,
  IS_ROLEMEMBER('db_ddladmin') as db_ddladmin`;
export const MSSQL_PERMS_SQL = "select permission_name from fn_my_permissions(NULL, 'DATABASE')";
export const MSSQL_SERVER_PERMS_SQL = "select permission_name from fn_my_permissions(NULL, 'SERVER')";
export const MSSQL_WRITABLE_SQL = `select case when exists (
  select 1 from sys.objects o
  where o.is_ms_shipped = 0 and o.type in ('U', 'V')
    and (HAS_PERMS_BY_NAME(QUOTENAME(SCHEMA_NAME(o.schema_id)) + '.' + QUOTENAME(o.name), 'OBJECT', 'INSERT') = 1
      or HAS_PERMS_BY_NAME(QUOTENAME(SCHEMA_NAME(o.schema_id)) + '.' + QUOTENAME(o.name), 'OBJECT', 'UPDATE') = 1
      or HAS_PERMS_BY_NAME(QUOTENAME(SCHEMA_NAME(o.schema_id)) + '.' + QUOTENAME(o.name), 'OBJECT', 'DELETE') = 1
      or HAS_PERMS_BY_NAME(QUOTENAME(SCHEMA_NAME(o.schema_id)) + '.' + QUOTENAME(o.name), 'OBJECT', 'ALTER') = 1
      or HAS_PERMS_BY_NAME(QUOTENAME(SCHEMA_NAME(o.schema_id)) + '.' + QUOTENAME(o.name), 'OBJECT', 'TAKE OWNERSHIP') = 1
      or HAS_PERMS_BY_NAME(QUOTENAME(SCHEMA_NAME(o.schema_id)) + '.' + QUOTENAME(o.name), 'OBJECT', 'CONTROL') = 1)
) or exists (
  select 1 from sys.schemas sc
  where sc.name not in ('sys', 'INFORMATION_SCHEMA', 'db_owner', 'db_accessadmin', 'db_securityadmin', 'db_ddladmin',
    'db_backupoperator', 'db_datareader', 'db_datawriter', 'db_denydatareader', 'db_denydatawriter')
    and (HAS_PERMS_BY_NAME(QUOTENAME(sc.name), 'SCHEMA', 'ALTER') = 1
      or HAS_PERMS_BY_NAME(QUOTENAME(sc.name), 'SCHEMA', 'CONTROL') = 1
      or HAS_PERMS_BY_NAME(QUOTENAME(sc.name), 'SCHEMA', 'TAKE OWNERSHIP') = 1)
) then 1 else 0 end as writable`;

export const MYSQL_GRANTS_SQL = 'SHOW GRANTS';
export const MYSQL_ROLES_SQL = 'select count(*) as n from information_schema.APPLICABLE_ROLES';

export const READ_ONLY_BUDGET_MS = 5_000;

const truthy1 = (v: unknown): boolean => v === true || v === 1 || v === 't';

function first(rows: Row[], key: string): unknown {
  return rows[0]?.[key];
}

async function runChecks(session: TestSession): Promise<ReadOnlyFinding[]> {
  switch (session.dialect) {
    case 'postgres': {
      const c = (await session.query(PG_CATALOG_SQL))[0];
      const role = c && truthy1(c.role_found) ? { rolsuper: c.rolsuper, rolcreaterole: c.rolcreaterole, rolbypassrls: c.rolbypassrls } : null;
      const writable = c?.writable;
      const canCreate = c?.can_create;
      const membership = c?.member_of_roles;
      const probe = await session.ddlProbe(`noesis_ro_probe_${randomBytes(4).toString('hex')}`);
      return postgresFindings({
        role,
        writableRelation: writable,
        schemaCreate: canCreate,
        roleMembership: membership,
        probe,
      });
    }
    case 'mssql': {
      const r = (await session.query(MSSQL_ROLES_SQL))[0] ?? {};
      const perms = (await session.query(MSSQL_PERMS_SQL)).map((row) => String(row.permission_name ?? ''));
      const serverPerms = (await session.query(MSSQL_SERVER_PERMS_SQL)).map((row) => String(row.permission_name ?? ''));
      const writable = first(await session.query(MSSQL_WRITABLE_SQL), 'writable');
      const probe = await session.ddlProbe(`noesis_ro_probe_${randomBytes(4).toString('hex')}`);
      return mssqlFindings({
        sysadmin: r.sysadmin,
        dbOwner: r.db_owner,
        dbDatawriter: r.db_datawriter,
        dbDdladmin: r.db_ddladmin,
        permissions: perms,
        serverPermissions: serverPerms,
        writableObject: writable,
        probe,
      });
    }
    case 'mysql': {
      const grants = (await session.query(MYSQL_GRANTS_SQL)).map((row) => String(Object.values(row)[0] ?? ''));
      let roles = 0;
      try {
        roles = Number(first(await session.query(MYSQL_ROLES_SQL), 'n') ?? 0);
      } catch {
        // MariaDB / MySQL 5.7 have no APPLICABLE_ROLES view; SHOW GRANTS covers role grants there.
        roles = 0;
      }
      return mysqlFindings({ grants, applicableRoles: roles });
    }
    case 'bigquery': {
      const probe = await session.ddlProbe(`noesis_ro_probe_${randomBytes(4).toString('hex')}`);
      return probe.kind === 'denied' ? [] : [finding(probe.kind === 'allowed' ? 'ddl_probe_allowed' : 'ddl_probe_inconclusive')];
    }
    case 'snowflake': {
      const probe = await session.ddlProbe(`noesis_ro_probe_${randomBytes(4).toString('hex')}`);
      return probe.kind === 'denied' ? [] : [finding(probe.kind === 'allowed' ? 'ddl_probe_allowed' : 'ddl_probe_inconclusive')];
    }
    case 'clickhouse': {
      const probe = await session.ddlProbe(`noesis_ro_probe_${randomBytes(4).toString('hex')}`);
      return probe.kind === 'denied' ? [] : [finding(probe.kind === 'allowed' ? 'ddl_probe_allowed' : 'ddl_probe_inconclusive')];
    }
  }
}

/**
 * Runs the read-only verification within a 5 s budget. Fails closed: any query error or
 * timeout yields a finding, so an unverifiable account is rejected.
 */
export async function checkReadOnly(session: TestSession, budgetMs = READ_ONLY_BUDGET_MS): Promise<ReadOnlyFinding[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<ReadOnlyFinding[]>((resolve) => {
    timer = setTimeout(() => resolve([finding('check_timeout')]), budgetMs);
  });
  try {
    return await Promise.race([runChecks(session).catch(() => [finding('check_failed')]), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
