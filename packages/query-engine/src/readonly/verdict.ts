import type { ReadOnlyFinding } from '@noesis/shared';
import type { DdlProbeOutcome } from '../connectors/session';

/** Fixed messages; findings never carry names of customer objects or driver text. */
const MESSAGES = {
  superuser: 'The database user is a superuser.',
  createrole: 'The database user can create roles.',
  bypassrls: 'The database user bypasses row-level security.',
  writable_relation: 'The database user can modify at least one table or view.',
  schema_create: 'The database user can create objects in a schema.',
  ddl_probe_allowed: 'The database user was able to create a table.',
  ddl_probe_inconclusive: 'The write-protection probe was inconclusive.',
  check_failed: 'The read-only check could not be completed.',
  check_timeout: 'The read-only check took too long.',
  sysadmin: 'The login is a member of the sysadmin server role.',
  privileged_role: 'The database user is in a privileged database role.',
  write_permission: 'The database user holds write or administrative permissions.',
  writable_object: 'The database user can modify at least one table or view.',
  grant_write: 'The account holds write or administrative privileges.',
  roles_unverifiable: 'The account uses roles, which cannot be verified. Use a plain user.',
} as const;

export type FindingCode = keyof typeof MESSAGES;

export function finding(code: FindingCode): ReadOnlyFinding {
  return { code, message: MESSAGES[code] };
}

const truthy = (v: unknown): boolean => v === true || v === 1 || v === '1' || v === 1n || v === 't';

// ---- postgres / demo -------------------------------------------------------------------

export interface PgVerdictInput {
  role: { rolsuper?: unknown; rolcreaterole?: unknown; rolbypassrls?: unknown } | null;
  writableRelation: unknown;
  schemaCreate: unknown;
  probe: DdlProbeOutcome;
}

export function postgresFindings(i: PgVerdictInput): ReadOnlyFinding[] {
  const out: ReadOnlyFinding[] = [];
  if (!i.role) out.push(finding('check_failed'));
  else {
    if (truthy(i.role.rolsuper)) out.push(finding('superuser'));
    if (truthy(i.role.rolcreaterole)) out.push(finding('createrole'));
    if (truthy(i.role.rolbypassrls)) out.push(finding('bypassrls'));
  }
  if (truthy(i.writableRelation)) out.push(finding('writable_relation'));
  if (truthy(i.schemaCreate)) out.push(finding('schema_create'));
  out.push(...probeFinding(i.probe, ['42501']));
  return out;
}

function probeFinding(p: DdlProbeOutcome, deniedCodes: string[]): ReadOnlyFinding[] {
  if (p.kind === 'allowed') return [finding('ddl_probe_allowed')];
  if (p.kind === 'denied' && deniedCodes.includes(p.code)) return [];
  return [finding('ddl_probe_inconclusive')];
}

// ---- mssql -----------------------------------------------------------------------------

export const MSSQL_FORBIDDEN_PERMISSIONS = [
  'INSERT',
  'UPDATE',
  'DELETE',
  'ALTER',
  'CONTROL',
  'CREATE TABLE',
  'ALTER ANY SCHEMA',
] as const;

export interface MssqlVerdictInput {
  sysadmin: unknown;
  dbOwner: unknown;
  dbDatawriter: unknown;
  dbDdladmin: unknown;
  permissions: string[];
  writableObject: unknown;
  probe: DdlProbeOutcome;
}

export function mssqlFindings(i: MssqlVerdictInput): ReadOnlyFinding[] {
  const out: ReadOnlyFinding[] = [];
  if (truthy(i.sysadmin)) out.push(finding('sysadmin'));
  if (truthy(i.dbOwner) || truthy(i.dbDatawriter) || truthy(i.dbDdladmin)) out.push(finding('privileged_role'));
  const held = new Set(i.permissions.map((p) => p.trim().toUpperCase()));
  if (MSSQL_FORBIDDEN_PERMISSIONS.some((p) => held.has(p))) out.push(finding('write_permission'));
  if (truthy(i.writableObject)) out.push(finding('writable_object'));
  out.push(...probeFinding(i.probe, ['262', '229']));
  return out;
}

// ---- mysql -----------------------------------------------------------------------------

export const MYSQL_FORBIDDEN_PRIVILEGES = new Set([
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
  'ALL',
  // Beyond the spec list: object-creating or account-administering privileges.
  'CREATE ROUTINE',
  'ALTER ROUTINE',
  'CREATE USER',
  'CREATE ROLE',
  'DROP ROLE',
]);

/** Splits on top-level commas (column lists such as `SELECT (a, b)` stay intact). */
function splitPrivileges(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of list) {
    if (ch === '(') depth++;
    if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  parts.push(cur);
  return parts.map((p) => p.replace(/\(.*\)/s, '').trim().toUpperCase()).filter(Boolean);
}

export type ParsedGrant = { kind: 'privileges'; privileges: string[] } | { kind: 'role' } | { kind: 'unknown' };

export function parseMysqlGrant(line: string): ParsedGrant {
  const priv = /^GRANT\s+([\s\S]+?)\s+ON\s+/i.exec(line);
  if (priv) return { kind: 'privileges', privileges: splitPrivileges(priv[1] as string) };
  if (/^GRANT\s+[\s\S]+\s+TO\s+/i.test(line)) return { kind: 'role' };
  return { kind: 'unknown' };
}

export interface MysqlVerdictInput {
  grants: string[];
  applicableRoles: number;
}

export function mysqlFindings(i: MysqlVerdictInput): ReadOnlyFinding[] {
  const out: ReadOnlyFinding[] = [];
  let writable = false;
  let rolesSeen = i.applicableRoles > 0;
  let unparsed = false;
  for (const line of i.grants) {
    const g = parseMysqlGrant(line);
    if (g.kind === 'privileges') {
      if (g.privileges.some((p) => MYSQL_FORBIDDEN_PRIVILEGES.has(p))) writable = true;
    } else if (g.kind === 'role') rolesSeen = true;
    else unparsed = true;
  }
  if (writable) out.push(finding('grant_write'));
  if (rolesSeen) out.push(finding('roles_unverifiable'));
  if (unparsed || i.grants.length === 0) out.push(finding('check_failed'));
  return out;
}
