import {
  CreateDatasourceRequest,
  type DatasourceType,
  type ReadOnlyFinding,
  type SchemaResponse,
} from '@noesis/shared';

export type RealDatasourceType = Exclude<DatasourceType, 'demo'>;

export const DEFAULT_PORTS: Record<RealDatasourceType, number> = {
  postgres: 5432,
  mysql: 3306,
  mssql: 1433,
};

export const TYPE_LABELS: Record<DatasourceType, string> = {
  postgres: 'PostgreSQL',
  mysql: 'MySQL',
  mssql: 'SQL Server',
  demo: 'Demo data',
};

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
};

export type DatasourceFormErrors = Partial<Record<keyof DatasourceFormValues, string>>;

/** Keeps the port in step with the type unless the user typed a custom one. */
export function portForTypeChange(current: string, from: RealDatasourceType, to: RealDatasourceType): string {
  return current.trim() === '' || current === String(DEFAULT_PORTS[from]) ? String(DEFAULT_PORTS[to]) : current;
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
};

/** Maps the form to a CreateDatasourceRequest, validating with the shared schema. */
export function buildCreateDatasourceRequest(
  workspaceId: string,
  v: DatasourceFormValues,
): { ok: true; value: CreateDatasourceRequest } | { ok: false; errors: DatasourceFormErrors } {
  const port = v.port.trim() === '' ? Number.NaN : Number(v.port);
  const config =
    v.type === 'mssql'
      ? {
          type: 'mssql' as const,
          host: v.host.trim(),
          port,
          database: v.database.trim(),
          user: v.user.trim(),
          trustServerCertificate: v.trustServerCertificate,
        }
      : {
          type: v.type,
          host: v.host.trim(),
          port,
          database: v.database.trim(),
          user: v.user.trim(),
          ssl: { mode: v.sslMode, ...(v.caPem.trim() ? { caPem: v.caPem.trim() } : {}) },
        };
  const parsed = CreateDatasourceRequest.safeParse({
    workspaceId,
    name: v.name,
    config,
    secret: v.password === '' ? undefined : { password: v.password },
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
export function readOnlyVerdict(r: { ok: boolean; findings: ReadOnlyFinding[] }): {
  tone: 'ok' | 'bad';
  title: string;
} {
  return r.ok
    ? { tone: 'ok', title: 'Read-only verified' }
    : { tone: 'bad', title: 'Not read-only: this datasource cannot be used until the user is restricted' };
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
