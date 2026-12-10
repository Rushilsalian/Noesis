import { z } from 'zod';
import { Uuid } from './common';

/** Physical column / schema / table name. Anything else must be exposed via a customer view. */
export const COLUMN_NAME_REGEX = /^[A-Za-z_][A-Za-z0-9_$]{0,127}$/;
/** Dataset-local key used by the UI and by query specs (also the SQL output alias). */
export const FIELD_NAME_REGEX = /^[a-z][a-z0-9_]{0,62}$/;

export const ColumnName = z.string().regex(COLUMN_NAME_REGEX);
export type ColumnName = z.infer<typeof ColumnName>;

export const FieldName = z.string().regex(FIELD_NAME_REGEX);
export type FieldName = z.infer<typeof FieldName>;

/** Stored in `source_ref` as JSON text, never as a dotted string. */
export const TableRef = z.strictObject({ schema: ColumnName, table: ColumnName });
export type TableRef = z.infer<typeof TableRef>;

export const DatasourceType = z.enum([
  'postgres',
  'mysql',
  'mssql',
  'bigquery',
  'snowflake',
  'clickhouse',
  'demo',
]);
export type DatasourceType = z.infer<typeof DatasourceType>;

/** Hostname or IP literal; no scheme, path, credentials, whitespace or control characters. */
export const Host = z
  .string()
  .min(1)
  .max(253)
  .refine((s) => !/[\s@/\\?#]/.test(s) && !s.includes('://'), {
    message: 'Must be a hostname or IP address without scheme, path or credentials',
  })
  .refine((s) => !/[\u0000-\u001f\u007f]/.test(s), { message: 'Invalid characters' });
export type Host = z.infer<typeof Host>;

const Port = z.number().int().min(1).max(65535);
const DbName = z.string().min(1).max(128);
const DbUser = z.string().min(1).max(128);

export const SslConfig = z.strictObject({
  mode: z.enum(['require', 'verify-full']),
  caPem: z
    .string()
    .max(16 * 1024)
    .optional(),
});
export type SslConfig = z.infer<typeof SslConfig>;

export const PostgresConfig = z.strictObject({
  type: z.literal('postgres'),
  host: Host,
  port: Port,
  database: DbName,
  user: DbUser,
  ssl: SslConfig,
});
export const MysqlConfig = z.strictObject({
  type: z.literal('mysql'),
  host: Host,
  port: Port,
  database: DbName,
  user: DbUser,
  ssl: SslConfig,
});
/** `trustServerCertificate: true` is accepted only when private hosts are allowed (server-enforced). */
export const MssqlConfig = z.strictObject({
  type: z.literal('mssql'),
  host: Host,
  port: Port,
  database: DbName,
  user: DbUser,
  trustServerCertificate: z.boolean(),
});
export const BigQueryConfig = z.strictObject({
  type: z.literal('bigquery'),
  projectId: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/, 'Invalid GCP projectId'),
  dataset: ColumnName,
  location: z.string().trim().min(1).max(64).optional(),
});
export const SnowflakeConfig = z.strictObject({
  type: z.literal('snowflake'),
  host: Host,
  database: DbName,
  schema: ColumnName,
  warehouse: DbName,
  user: DbUser,
  role: DbName.optional(),
});
export const ClickHouseConfig = z.strictObject({
  type: z.literal('clickhouse'),
  host: Host,
  port: Port,
  database: DbName,
  user: DbUser,
  ssl: SslConfig,
});
export const DemoConfig = z.strictObject({ type: z.literal('demo') });

export const DatasourceConfig = z.discriminatedUnion('type', [
  PostgresConfig,
  MysqlConfig,
  MssqlConfig,
  BigQueryConfig,
  SnowflakeConfig,
  ClickHouseConfig,
  DemoConfig,
]);
export type DatasourceConfig = z.infer<typeof DatasourceConfig>;

/** Write-only; never present in any response. Supports DB passwords, Snowflake PATs, and GCP SA JSON. */
export const DatasourceSecret = z.strictObject({ password: z.string().min(1).max(16384) });
export type DatasourceSecret = z.infer<typeof DatasourceSecret>;

/**
 * Types whose connectors run every query in a transaction that cannot persist writes
 * (postgres/mysql: READ ONLY transaction; mssql: always rolled back). Only these may accept a
 * write-capable login, and only with an explicit, audited owner acknowledgement.
 */
export const WRITE_ACCESS_ACCEPTABLE_TYPES = ['postgres', 'mysql', 'mssql'] as const satisfies readonly DatasourceType[];
export function canAcceptWriteAccess(type: DatasourceType): boolean {
  return (WRITE_ACCESS_ACCEPTABLE_TYPES as readonly DatasourceType[]).includes(type);
}

export const DatasourceStatus = z.enum(['pending', 'active', 'error']);
export type DatasourceStatus = z.infer<typeof DatasourceStatus>;

export const DatasourceName = z.string().trim().min(1).max(80);

export const CreateDatasourceRequest = z
  .strictObject({
    workspaceId: Uuid,
    name: DatasourceName,
    config: DatasourceConfig,
    secret: DatasourceSecret.optional(),
    /** Owner acknowledgement that the login may hold write permissions (see WRITE_ACCESS_ACCEPTABLE_TYPES). */
    acceptWriteAccess: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    const isDemo = v.config.type === 'demo';
    if (v.acceptWriteAccess && !canAcceptWriteAccess(v.config.type)) {
      ctx.addIssue({ code: 'custom', path: ['acceptWriteAccess'], message: 'This datasource type must use a read-only login' });
    }
    if (isDemo && v.secret) {
      ctx.addIssue({ code: 'custom', path: ['secret'], message: 'The demo datasource has no secret' });
    }
    if (!isDemo && !v.secret) {
      ctx.addIssue({ code: 'custom', path: ['secret'], message: 'A password is required' });
    }
  });
export type CreateDatasourceRequest = z.infer<typeof CreateDatasourceRequest>;

/**
 * Omitted `secret` keeps the stored password. Changing `config` or `secret` clears a previous
 * write-access acknowledgement unless `acceptWriteAccess: true` is sent again.
 */
export const UpdateDatasourceRequest = z.strictObject({
  name: DatasourceName.optional(),
  config: DatasourceConfig.optional(),
  secret: DatasourceSecret.optional(),
  acceptWriteAccess: z.boolean().optional(),
});
export type UpdateDatasourceRequest = z.infer<typeof UpdateDatasourceRequest>;

export const DatasourceSummary = z.strictObject({
  id: Uuid,
  workspaceId: Uuid,
  name: z.string(),
  config: DatasourceConfig,
  status: DatasourceStatus,
  lastTestedAt: z.iso.datetime({ offset: true }).nullable(),
  lastErrorCode: z.string().nullable(),
  hasSecret: z.boolean(),
  configVersion: z.number().int().min(1),
  /** The owner accepted a login that may hold write permissions. */
  writeAccessAccepted: z.boolean(),
});
export type DatasourceSummary = z.infer<typeof DatasourceSummary>;

export const ReadOnlyFinding = z.strictObject({
  code: z.string().min(1).max(64),
  message: z.string().max(200),
});
export type ReadOnlyFinding = z.infer<typeof ReadOnlyFinding>;

export const TestDatasourceResponse = z.strictObject({
  ok: z.boolean(),
  latencyMs: z.number().int().min(0),
  serverVersion: z.string().max(200).nullable(),
  readOnly: z.strictObject({ ok: z.boolean(), findings: z.array(ReadOnlyFinding) }),
  /** True when the login is not read-only but the owner accepted write access, so the datasource is still usable. */
  writeAccessAccepted: z.boolean(),
});
export type TestDatasourceResponse = z.infer<typeof TestDatasourceResponse>;

export const SchemaColumn = z.strictObject({
  name: z.string(),
  dataType: z.string(),
  nullable: z.boolean(),
});
export const SchemaTable = z.strictObject({
  schema: z.string(),
  name: z.string(),
  kind: z.enum(['table', 'view']),
  columns: z.array(SchemaColumn),
});
export const SchemaResponse = z.strictObject({
  tables: z.array(SchemaTable),
  truncated: z.boolean(),
});
export type SchemaResponse = z.infer<typeof SchemaResponse>;
