import {
  CreateDatasourceRequest,
  canAcceptWriteAccess,
  type DatasourceConfig,
  type DatasourceType,
  type ReadOnlyFinding,
  type SchemaResponse,
} from '@noesis/shared';

export type RealDatasourceType = Exclude<DatasourceType, 'demo'>;

export const DEFAULT_PORTS: Partial<Record<RealDatasourceType, number>> = {
  postgres: 5432,
  mysql: 3306,
  mssql: 1433,
  clickhouse: 8443,
};

export const TYPE_LABELS: Record<DatasourceType, string> = {
  postgres: 'PostgreSQL',
  mysql: 'MySQL',
  mssql: 'SQL Server',
  bigquery: 'BigQuery',
  snowflake: 'Snowflake',
  clickhouse: 'ClickHouse',
  demo: 'Demo data',
};

/** Safe user-facing connection summary across every datasource config union member. */
export function formatDatasourceSubtitle(c: DatasourceConfig): string {
  const label = TYPE_LABELS[c.type];
  switch (c.type) {
    case 'demo':
      return label;
    case 'bigquery':
      return `${label} · ${c.projectId}.${c.dataset}${c.location ? ` (${c.location})` : ''}`;
    case 'snowflake':
      return `${label} · ${c.host} / ${c.database}.${c.schema}`;
    case 'postgres':
    case 'mysql':
    case 'mssql':
    case 'clickhouse':
      return `${label} · ${c.host}:${c.port} / ${c.database}`;
  }
}

/** Tables the built-in demo datasource exposes. */
export const DEMO_TABLES: readonly string[] = ['noesis_demo_orders', 'noesis_demo_customers'];

export interface DatasourceFormValues {
  name: string;
  type: RealDatasourceType;
  host: string;
  port: string;
  database: string;
  user: string;
  password: string;
  sslMode: 'require' | 'verify-full';
  caPem: string;
  trustServerCertificate: boolean;
  /** Admin/owner acknowledgement that the login may hold write permissions (postgres/mysql/mssql). */
  acceptWriteAccess: boolean;
  projectId: string;
  dataset: string;
  location: string;
  schema: string;
  warehouse: string;
  role: string;
}

export const EMPTY_DATASOURCE_FORM: DatasourceFormValues = {
  name: '',
  type: 'postgres',
  host: '',
  port: String(DEFAULT_PORTS.postgres),
  database: '',
  user: '',
  password: '',
  sslMode: 'require',
  caPem: '',
  trustServerCertificate: false,
  acceptWriteAccess: false,
  projectId: '',
  dataset: '',
  location: 'US',
  schema: 'PUBLIC',
  warehouse: '',
  role: '',
};

export type DatasourceFormErrors = Partial<Record<keyof DatasourceFormValues, string>>;

/** Keeps the port in step with the type unless the user typed a custom one. */
export function portForTypeChange(current: string, from: RealDatasourceType, to: RealDatasourceType): string {
  const toPort = DEFAULT_PORTS[to];
  if (toPort === undefined) return current;
  const fromPort = DEFAULT_PORTS[from];
  return current.trim() === '' || (fromPort !== undefined && current === String(fromPort))
    ? String(toPort)
    : current;
}

const FIELD_FOR_PATH: Record<string, keyof DatasourceFormValues> = {
  name: 'name',
  host: 'host',
  port: 'port',
  database: 'database',
  user: 'user',
  password: 'password',
  secret: 'password',
  mode: 'sslMode',
  caPem: 'caPem',
  trustServerCertificate: 'trustServerCertificate',
  acceptWriteAccess: 'acceptWriteAccess',
  projectId: 'projectId',
  dataset: 'dataset',
  location: 'location',
  schema: 'schema',
  warehouse: 'warehouse',
  role: 'role',
};

/** Maps the form to a CreateDatasourceRequest, validating with the shared schema. */
export function buildCreateDatasourceRequest(
  workspaceId: string,
  v: DatasourceFormValues,
): { ok: true; value: CreateDatasourceRequest } | { ok: false; errors: DatasourceFormErrors } {
  const port = v.port.trim() === '' ? Number.NaN : Number(v.port);
  let config: DatasourceConfig;
  if (v.type === 'mssql') {
    config = {
      type: 'mssql',
      host: v.host.trim(),
      port,
      database: v.database.trim(),
      user: v.user.trim(),
      trustServerCertificate: v.trustServerCertificate,
    };
  } else if (v.type === 'bigquery') {
    config = {
      type: 'bigquery',
      projectId: v.projectId.trim(),
      dataset: v.dataset.trim(),
      ...(v.location.trim() ? { location: v.location.trim() } : {}),
    };
  } else if (v.type === 'snowflake') {
    config = {
      type: 'snowflake',
      host: v.host.trim(),
      database: v.database.trim(),
      schema: v.schema.trim(),
      warehouse: v.warehouse.trim(),
      user: v.user.trim(),
      ...(v.role.trim() ? { role: v.role.trim() } : {}),
    };
  } else {
    config = {
      type: v.type,
      host: v.host.trim(),
      port,
      database: v.database.trim(),
      user: v.user.trim(),
      ssl: { mode: v.sslMode, ...(v.caPem.trim() ? { caPem: v.caPem.trim() } : {}) },
    };
  }
  const parsed = CreateDatasourceRequest.safeParse({
    workspaceId,
    name: v.name,
    config,
    secret: v.password === '' ? undefined : { password: v.password },
    ...(v.acceptWriteAccess && canAcceptWriteAccess(v.type) ? { acceptWriteAccess: true } : {}),
  });
  if (parsed.success) return { ok: true, value: parsed.data };
  const errors: DatasourceFormErrors = {};
  for (const issue of parsed.error.issues) {
    const key = [...issue.path]
      .reverse()
      .map((p) => FIELD_FOR_PATH[String(p)])
      .find((k): k is keyof DatasourceFormValues => k !== undefined);
    const target = key ?? 'name';
    errors[target] ??= issue.path.includes('port') ? 'Enter a port from 1 to 65535' : issue.message;
  }
  // Refinements only run once the object parses, so report a missing password up front.
  if (v.password === '') errors.password = 'A password is required';
  return { ok: false, errors };
}

export function buildDemoDatasourceRequest(workspaceId: string, name = 'Demo data') {
  return CreateDatasourceRequest.parse({ workspaceId, name, config: { type: 'demo' } });
}

/** Human summary of the read-only verdict for display. */
export function readOnlyVerdict(r: { ok: boolean; findings: ReadOnlyFinding[]; writeAccessAccepted?: boolean }): {
  tone: 'ok' | 'warn' | 'bad';
  title: string;
} {
  if (r.ok) return { tone: 'ok', title: 'Read-only verified' };
  return r.writeAccessAccepted
    ? {
        tone: 'warn',
        title: 'Write access accepted: the login can write, but every Noesis query runs in a transaction that is rolled back',
      }
    : {
        tone: 'bad',
        title: 'Not read-only: restrict the login, or an admin can accept write access below',
      };
}

export interface TableOption {
  schema: string;
  name: string;
  kind: 'table' | 'view';
  columns: SchemaResponse['tables'][number]['columns'];
}

/** Demo datasources offer only the two demo tables; others offer everything. */
export function selectableTables(schema: SchemaResponse, isDemo: boolean): TableOption[] {
  return schema.tables.filter((t) => !isDemo || DEMO_TABLES.includes(t.name));
}
