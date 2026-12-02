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
  where me.rolname = current_user and r.rolname not like 'pg\\_%'
) as member_of_roles`;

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
      or HAS_PERMS_BY_NAME(QUOTENAME(SCHEMA_NAME(o.schema_id)) + '.' + QUOTENAME(o.name), 'OBJECT', 'DELETE') = 1)
) then 1 else 0 end as writable`;

export const MYSQL_GRANTS_SQL = 'SHOW GRANTS';
export const MYSQL_ROLES_SQL = 'select count(*) as n from information_schema.APPLICABLE_ROLES';

export const READ_ONLY_BUDGET_MS = 5_000;

function first(rows: Row[], key: string): unknown {
  return rows[0]?.[key];
}

async function runChecks(session: TestSession): Promise<ReadOnlyFinding[]> {
  switch (session.dialect) {
    case 'postgres': {
      const role = (await session.query(PG_ROLE_SQL))[0] ?? null;
      const writable = first(await session.query(PG_WRITABLE_SQL), 'writable');
      const canCreate = first(await session.query(PG_SCHEMA_CREATE_SQL), 'can_create');
      const membership = first(await session.query(PG_MEMBERSHIP_SQL), 'member_of_roles');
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
