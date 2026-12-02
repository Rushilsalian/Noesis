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
  it('accepts a read-only postgres session', async () => {
    const s = fakeSession(
      'postgres',
      (sql) => {
        if (sql.includes('pg_roles')) return [{ rolsuper: false, rolcreaterole: false, rolbypassrls: false }];
        if (sql.includes('has_table_privilege')) return [{ writable: false }];
        return [{ can_create: false }];
      },
      denied,
    );
    expect(await checkReadOnly(s)).toEqual([]);
  });
  it('rejects a writable postgres session', async () => {
    const s = fakeSession(
      'postgres',
      (sql) => {
        if (sql.includes('pg_roles')) return [{ rolsuper: false, rolcreaterole: false, rolbypassrls: false }];
        if (sql.includes('has_table_privilege')) return [{ writable: true }];
        return [{ can_create: true }];
      },
      { kind: 'allowed' },
    );
    expect(codes(await checkReadOnly(s))).toEqual(['ddl_probe_allowed', 'schema_create', 'writable_relation']);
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
