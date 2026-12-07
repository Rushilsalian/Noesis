import { describe, expect, it } from 'vitest';
import {
  EMPTY_DATASOURCE_FORM,
  buildCreateDatasourceRequest,
  buildDemoDatasourceRequest,
  portForTypeChange,
  selectableTables,
} from './datasource-logic';

const WS = '11111111-1111-4111-8111-111111111111';
const valid = {
  ...EMPTY_DATASOURCE_FORM,
  name: 'Prod',
  host: 'db.example.com',
  database: 'app',
  user: 'ro',
  password: 'pw',
};

describe('buildCreateDatasourceRequest', () => {
  it('builds a postgres request with ssl and secret', () => {
    const r = buildCreateDatasourceRequest(WS, valid);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.config).toMatchObject({ type: 'postgres', port: 5432, ssl: { mode: 'require' } });
      expect(r.value.secret).toEqual({ password: 'pw' });
    }
  });
  it('builds an mssql request without ssl', () => {
    const r = buildCreateDatasourceRequest(WS, { ...valid, type: 'mssql', port: '1433' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.config).toMatchObject({ type: 'mssql', trustServerCertificate: false });
  });
  it('reports field errors', () => {
    const r = buildCreateDatasourceRequest(WS, { ...valid, host: 'https://x.com/', port: '', password: '' });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.host).toBeDefined();
      expect(r.errors.port).toBeDefined();
      expect(r.errors.password).toBeDefined();
    }
  });
  it('demo request has no secret', () => {
    const d = buildDemoDatasourceRequest(WS);
    expect(d.config).toEqual({ type: 'demo' });
    expect(d.secret).toBeUndefined();
  });
  it('builds bigquery, snowflake, and clickhouse requests cleanly', () => {
    const bq = buildCreateDatasourceRequest(WS, {
      ...valid,
      type: 'bigquery',
      projectId: 'my-gcp-project',
      dataset: 'analytics',
      location: 'asia-south1',
      password: '{"client_email":"sa@my-gcp-project.iam.gserviceaccount.com","private_key":"-----BEGIN PRIVATE KEY-----\\n"}',
    });
    expect(bq.ok).toBe(true);
    if (bq.ok) expect(bq.value.config).toMatchObject({ type: 'bigquery', projectId: 'my-gcp-project', dataset: 'analytics' });

    const sf = buildCreateDatasourceRequest(WS, {
      ...valid,
      type: 'snowflake',
      host: 'org-acc.snowflakecomputing.com',
      database: 'PROD_DB',
      schema: 'ANALYTICS',
      warehouse: 'COMPUTE_WH',
    });
    expect(sf.ok).toBe(true);
    if (sf.ok) expect(sf.value.config).toMatchObject({ type: 'snowflake', warehouse: 'COMPUTE_WH' });

    const ch = buildCreateDatasourceRequest(WS, {
      ...valid,
      type: 'clickhouse',
      host: 'ch.example.com',
      port: '8443',
    });
    expect(ch.ok).toBe(true);
    if (ch.ok) expect(ch.value.config).toMatchObject({ type: 'clickhouse', port: 8443 });
  });
});

describe('port and tables', () => {
  it('follows type changes unless customised', () => {
    expect(portForTypeChange('5432', 'postgres', 'mysql')).toBe('3306');
    expect(portForTypeChange('6543', 'postgres', 'mysql')).toBe('6543');
  });
  it('offers only demo tables for demo datasources', () => {
    const schema = {
      truncated: false,
      tables: [
        { schema: 'public', name: 'noesis_demo_orders', kind: 'table' as const, columns: [] },
        { schema: 'public', name: 'noesis_workspaces', kind: 'table' as const, columns: [] },
      ],
    };
    expect(selectableTables(schema, true).map((t) => t.name)).toEqual(['noesis_demo_orders']);
    expect(selectableTables(schema, false)).toHaveLength(2);
  });
});
