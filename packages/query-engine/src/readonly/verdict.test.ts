import { describe, expect, it } from 'vitest';
import type { DdlProbeOutcome, Row, TestSession } from '../connectors/session';
import { checkReadOnly } from './check';
import { mssqlFindings, mysqlFindings, parseMysqlGrant, postgresFindings } from './verdict';

const codes = (f: { code: string }[]) => f.map((x) => x.code).sort();
const denied: DdlProbeOutcome = { kind: 'denied', code: '42501' };

describe('postgres verdict', () => {
  const clean = {
    role: { rolsuper: false, rolcreaterole: false, rolbypassrls: false },
    writableRelation: false,
    schemaCreate: false,
    probe: denied,
  };
  it('accepts a read-only role', () => expect(postgresFindings(clean)).toEqual([]));
  it('rejects superuser, createrole, bypassrls', () => {
    const f = postgresFindings({ ...clean, role: { rolsuper: true, rolcreaterole: true, rolbypassrls: true } });
    expect(codes(f)).toEqual(['bypassrls', 'createrole', 'superuser']);
  });
  it('rejects writable relations and schema CREATE', () => {
    expect(codes(postgresFindings({ ...clean, writableRelation: true, schemaCreate: true }))).toEqual([
      'schema_create',
      'writable_relation',
    ]);
  });
  it('rejects when the DDL probe succeeds', () => {
    expect(codes(postgresFindings({ ...clean, probe: { kind: 'allowed' } }))).toEqual(['ddl_probe_allowed']);
  });
  it('rejects an inconclusive probe (anything but 42501)', () => {
    expect(codes(postgresFindings({ ...clean, probe: { kind: 'error', code: '3F000' } }))).toEqual([
      'ddl_probe_inconclusive',
    ]);
    expect(codes(postgresFindings({ ...clean, probe: { kind: 'denied', code: '42P01' } }))).toEqual([
      'ddl_probe_inconclusive',
    ]);
  });
  it('fails closed with no role row', () => {
    expect(codes(postgresFindings({ ...clean, role: null }))).toEqual(['check_failed']);
  });
});

describe('mssql verdict', () => {
  const clean = {
    sysadmin: 0,
    dbOwner: 0,
    dbDatawriter: 0,
    dbDdladmin: null,
    permissions: ['CONNECT', 'SELECT', 'VIEW DEFINITION'],
    writableObject: 0,
    probe: { kind: 'denied', code: '262' } as DdlProbeOutcome,
  };
  it('accepts a datareader-style login', () => expect(mssqlFindings(clean)).toEqual([]));
  it('accepts probe error 229', () => {
    expect(mssqlFindings({ ...clean, probe: { kind: 'denied', code: '229' } })).toEqual([]);
  });
  it('rejects sysadmin and privileged roles', () => {
    expect(codes(mssqlFindings({ ...clean, sysadmin: 1 }))).toEqual(['sysadmin']);
    expect(codes(mssqlFindings({ ...clean, dbOwner: 1 }))).toEqual(['privileged_role']);
    expect(codes(mssqlFindings({ ...clean, dbDatawriter: 1 }))).toEqual(['privileged_role']);
    expect(codes(mssqlFindings({ ...clean, dbDdladmin: 1 }))).toEqual(['privileged_role']);
  });
  it('rejects forbidden database permissions, case-insensitively', () => {
    for (const p of ['INSERT', 'update', 'DELETE', 'ALTER', 'CONTROL', 'CREATE TABLE', 'ALTER ANY SCHEMA']) {
      expect(codes(mssqlFindings({ ...clean, permissions: ['SELECT', p] }))).toEqual(['write_permission']);
    }
  });
  it('rejects writable objects and a successful probe', () => {
    expect(codes(mssqlFindings({ ...clean, writableObject: 1, probe: { kind: 'allowed' } }))).toEqual([
      'ddl_probe_allowed',
      'writable_object',
    ]);
  });
});

describe('mssql allow-list', () => {
  const base = {
    sysadmin: 0,
    dbOwner: 0,
    dbDatawriter: 0,
    dbDdladmin: 0,
    writableObject: 0,
    probe: { kind: 'denied', code: '262' } as DdlProbeOutcome,
  };
  it('accepts the documented read-only set (including VIEW DATABASE STATE and SHOWPLAN)', () => {
    expect(
      mssqlFindings({
        ...base,
        permissions: ['CONNECT', 'SELECT', 'VIEW DEFINITION', 'SHOWPLAN', 'VIEW DATABASE STATE', 'VIEW DATABASE PERFORMANCE STATE', 'VIEW SECURITY DEFINITION', 'VIEW PERFORMANCE DEFINITION', 'VIEW DATABASE SECURITY STATE', 'VIEW ANY COLUMN MASTER KEY DEFINITION', 'VIEW ANY COLUMN ENCRYPTION KEY DEFINITION'],
        serverPermissions: ['CONNECT SQL', 'VIEW ANY DATABASE'],
      }),
    ).toEqual([]);
  });
  it('flags db_securityadmin-style, EXECUTE, IMPERSONATE and unknown permissions', () => {
    for (const p of ['ALTER ANY ROLE', 'ALTER ANY USER', 'CREATE SCHEMA', 'EXECUTE', 'IMPERSONATE', 'REFERENCES', 'TAKE OWNERSHIP', 'SOMETHING NEW']) {
      expect(codes(mssqlFindings({ ...base, permissions: ['CONNECT', 'SELECT', p] }))).toEqual(['write_permission']);
    }
  });
  it('flags server permissions outside CONNECT SQL / VIEW ANY DATABASE', () => {
    for (const p of ['ALTER ANY LOGIN', 'VIEW SERVER STATE', 'CONTROL SERVER', 'IMPERSONATE ANY LOGIN']) {
      expect(codes(mssqlFindings({ ...base, permissions: ['CONNECT'], serverPermissions: ['CONNECT SQL', p] }))).toEqual([
        'server_permission',
      ]);
    }
  });
});

describe('mysql allow-list', () => {
  const grant = (privs: string) => `GRANT ${privs} ON *.* TO \`u\`@\`%\``;
  it('accepts USAGE, SELECT, SHOW VIEW, SHOW DATABASES only', () => {
    expect(
      mysqlFindings({ grants: [grant('USAGE, SHOW DATABASES'), grant('SELECT, SHOW VIEW')], applicableRoles: 0 }),
    ).toEqual([]);
  });
  it('flags EVENT, EXECUTE, PROXY, REFERENCES, LOCK TABLES, PROCESS and dynamic privileges', () => {
    for (const p of ['EVENT', 'EXECUTE', 'PROXY', 'REFERENCES', 'LOCK TABLES', 'PROCESS', 'SET_USER_ID,SYSTEM_VARIABLES_ADMIN']) {
      expect(codes(mysqlFindings({ grants: [grant(`SELECT, ${p}`)], applicableRoles: 0 }))).toEqual(['grant_write']);
    }
    expect(
      codes(
        mysqlFindings({
          grants: ['GRANT SELECT, EVENT, EXECUTE ON `app`.* TO `ro`@`%`', 'GRANT PROXY ON ``@`` TO `ro`@`%`'],
          applicableRoles: 0,
        }),
      ),
    ).toEqual(['grant_write']);
  });
});

describe('postgres membership', () => {
  it('flags membership of non-pg roles', () => {
    const clean = {
      role: { rolsuper: false, rolcreaterole: false, rolbypassrls: false },
      writableRelation: false,
      schemaCreate: false,
      probe: denied,
    };
    expect(codes(postgresFindings({ ...clean, roleMembership: true }))).toEqual(['role_membership']);
    expect(postgresFindings({ ...clean, roleMembership: false })).toEqual([]);
  });
});

describe('mysql verdict', () => {
  it('parses grants', () => {
    expect(parseMysqlGrant('GRANT SELECT, INSERT ON `db`.* TO `u`@`%`')).toEqual({
      kind: 'privileges',
      privileges: ['SELECT', 'INSERT'],
    });
    expect(parseMysqlGrant('GRANT SELECT (a, b), UPDATE (a) ON `db`.`t` TO `u`@`%`')).toEqual({
      kind: 'privileges',
      privileges: ['SELECT', 'UPDATE'],
    });
    expect(parseMysqlGrant('GRANT `analyst`@`%` TO `u`@`%`')).toEqual({ kind: 'role' });
    expect(parseMysqlGrant('something else')).toEqual({ kind: 'unknown' });
  });
  it('accepts select-only and usage grants', () => {
    expect(
      mysqlFindings({
        grants: ['GRANT USAGE ON *.* TO `u`@`%`', 'GRANT SELECT ON `db`.* TO `u`@`%`'],
        applicableRoles: 0,
      }),
    ).toEqual([]);
  });
  for (const p of [
    'INSERT',
    'UPDATE',
    'DELETE',
    'CREATE',
    'DROP',
    'ALTER',
    'INDEX',
    'TRIGGER',
    'CREATE VIEW',
    'FILE',
    'SUPER',
    'ALL PRIVILEGES',
  ]) {
    it(`rejects ${p}`, () => {
      expect(codes(mysqlFindings({ grants: [`GRANT SELECT, ${p} ON *.* TO \`u\`@\`%\``], applicableRoles: 0 }))).toEqual([
        'grant_write',
      ]);
    });
  }
  it('flags roles as unverifiable', () => {
    expect(codes(mysqlFindings({ grants: ['GRANT SELECT ON `db`.* TO `u`@`%`'], applicableRoles: 2 }))).toEqual([
      'roles_unverifiable',
    ]);
    expect(codes(mysqlFindings({ grants: ['GRANT `r`@`%` TO `u`@`%`'], applicableRoles: 0 }))).toEqual([
      'roles_unverifiable',
    ]);
  });
  it('fails closed when grants cannot be read', () => {
    expect(codes(mysqlFindings({ grants: [], applicableRoles: 0 }))).toEqual(['check_failed']);
  });
});

function fakeSession(dialect: TestSession['dialect'], rows: (sql: string) => Row[] | Error, probe: DdlProbeOutcome) {
  const session: TestSession = {
    dialect,
    serverVersion: async () => 'x',
    query: async (sql) => {
      const r = rows(sql);
      if (r instanceof Error) throw r;
      return r;
    },
    ddlProbe: async (name) => {
      expect(name).toMatch(/^noesis_ro_probe_[0-9a-f]{8}$/);
      return probe;
    },
    close: async () => undefined,
  };
  return session;
}

describe('checkReadOnly', () => {
  const pgRow = (o: Row = {}): Row => ({
    rolsuper: false,
    rolcreaterole: false,
    rolbypassrls: false,
    role_found: true,
    writable: false,
    can_create: false,
    member_of_roles: false,
    ...o,
  });
  it('accepts a read-only postgres session in a single catalog round trip', async () => {
    const seen: string[] = [];
    const s = fakeSession('postgres', (sql) => (seen.push(sql), [pgRow()]), denied);
    expect(await checkReadOnly(s)).toEqual([]);
    expect(seen).toHaveLength(1);
  });
  it('rejects a writable postgres session', async () => {
    const s = fakeSession('postgres', () => [pgRow({ writable: true, can_create: true })], { kind: 'allowed' });
    expect(codes(await checkReadOnly(s))).toEqual(['ddl_probe_allowed', 'schema_create', 'writable_relation']);
  });
  it('fails closed when the role row is missing', async () => {
    const s = fakeSession('postgres', () => [pgRow({ role_found: false })], denied);
    expect(codes(await checkReadOnly(s))).toEqual(['check_failed']);
  });
  it('fails closed when a catalog query errors', async () => {
    const s = fakeSession('postgres', () => new Error('boom'), denied);
    expect(codes(await checkReadOnly(s))).toEqual(['check_failed']);
  });
  it('fails closed on timeout', async () => {
    const s = fakeSession('postgres', () => [], denied);
    s.query = () => new Promise(() => undefined);
    expect(codes(await checkReadOnly(s, 20))).toEqual(['check_timeout']);
  });
  it('handles mssql sessions and tolerates missing APPLICABLE_ROLES on mysql', async () => {
    const ms = fakeSession(
      'mssql',
      (sql) => {
        if (sql.includes('IS_SRVROLEMEMBER')) return [{ sysadmin: 0, db_owner: 0, db_datawriter: 0, db_ddladmin: 0 }];
        if (sql.includes("'SERVER'")) return [{ permission_name: 'CONNECT SQL' }, { permission_name: 'VIEW ANY DATABASE' }];
        if (sql.includes('fn_my_permissions')) return [{ permission_name: 'SELECT' }, { permission_name: 'CONNECT' }];
        return [{ writable: 0 }];
      },
      { kind: 'denied', code: '262' },
    );
    expect(await checkReadOnly(ms)).toEqual([]);
    const my = fakeSession(
      'mysql',
      (sql) =>
        sql === 'SHOW GRANTS' ? [{ 'Grants for u@%': 'GRANT SELECT ON `d`.* TO `u`@`%`' }] : new Error('no such table'),
      { kind: 'error', code: null },
    );
    expect(await checkReadOnly(my)).toEqual([]);
  });
});
