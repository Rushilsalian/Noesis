import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { Dataset } from '@noesis/shared';
import { compileQuery } from '../compiler';
import { buildIntrospectQuery } from '../introspect/introspect';
import { checkReadOnly } from '../readonly/check';
import { createBigQueryConnector, openBigQuerySession, parseBigQueryCredentials } from './bigquery';
import { createClickHouseConnector, openClickHouseSession } from './clickhouse';
import { createSnowflakeConnector, openSnowflakeSession } from './snowflake';

const DATASET: Dataset = {
  id: '11111111-1111-4111-8111-111111111111',
  workspaceId: '22222222-2222-4222-8222-222222222222',
  datasourceId: '33333333-3333-4333-8333-333333333333',
  name: 'Orders',
  source: { schema: 'analytics', table: 'orders' },
  dimensions: [
    { name: 'order_date', label: 'Order Date', column: 'order_date', type: 'date' },
    { name: 'region', label: 'Region', column: 'region', type: 'string' },
  ],
  measures: [
    {
      name: 'revenue',
      label: 'Revenue',
      agg: 'sum',
      column: 'amount',
      format: { style: 'currency', currency: 'INR', notation: 'indian', compact: false, decimals: 2 },
    },
  ],
  tenantColumn: 'tenant_id',
  tenantColumnType: 'string',
  embeddable: true,
  cacheTtlSeconds: 600,
  version: 1,
};

describe('warehouse dialects & connectors (BigQuery, Snowflake, ClickHouse)', () => {
  it('compiles bound queries safely for bigquery (@pN), snowflake (:N), and clickhouse ({pN:Type})', () => {
    const spec = {
      datasetId: DATASET.id,
      dimensions: [{ field: 'order_date', grain: 'month' as const }],
      measures: ['revenue'],
      filters: [{ field: 'region', op: 'contains' as const, value: 'West' }],
      sort: [],
      limit: 50,
    };

    const bq = compileQuery({ spec, dataset: DATASET, dialect: 'bigquery', scope: { kind: 'tenant', value: 'acme' } });
    expect(bq.sql).toContain('DATE_TRUNC');
    expect(bq.sql).toContain('@p0');
    expect(bq.parameters).toEqual(['acme', '%West%', 51]);

    const sf = compileQuery({ spec, dataset: DATASET, dialect: 'snowflake', scope: { kind: 'tenant', value: 'acme' } });
    expect(sf.sql).toContain("DATE_TRUNC('month'");
    expect(sf.sql).toContain(':1');
    expect(sf.parameters).toEqual(['acme', '%West%', 51]);

    const ch = compileQuery({ spec, dataset: DATASET, dialect: 'clickhouse', scope: { kind: 'tenant', value: 'acme' } });
    expect(ch.sql).toContain('toStartOfMonth');
    expect(ch.sql).toContain('{p0:String}');
    expect(ch.parameters).toEqual(['acme', '%West%', 51]);
  });

  it('builds bound introspection queries for bigquery, snowflake, and clickhouse', () => {
    expect(buildIntrospectQuery({ type: 'bigquery', schema: 'analytics' }).sql).toContain('@p0');
    expect(buildIntrospectQuery({ type: 'snowflake', schema: 'PUBLIC' }).sql).toContain(':1');
    expect(buildIntrospectQuery({ type: 'clickhouse', database: 'logs' }).sql).toContain('{p0:String}');
  });

  it('executes queries and verifies read-only DDL probes on mocked BigQuery HTTPS API', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const creds = parseBigQueryCredentials(JSON.stringify({ client_email: 'ro@proj.iam.gserviceaccount.com', private_key: pem }));

    const mockFetch = vi
      .fn<typeof fetch>()
      // OAuth token response
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'ya29.mock', expires_in: 3600 }), { status: 200 }))
      // Query execution response
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            schema: { fields: [{ name: 'revenue' }] },
            rows: [{ f: [{ v: '4200' }] }],
            totalRows: '1',
          }),
          { status: 200 },
        ),
      )
      // DDL probe denied (403 -> read-only verified)
      .mockResolvedValueOnce(new Response('forbidden', { status: 403 }));

    const target = { projectId: 'my-proj', dataset: 'analytics', clientEmail: creds.clientEmail, privateKey: creds.privateKey };
    const conn = createBigQueryConnector(target, mockFetch);
    const res = await conn.execute({ sql: 'SELECT 4200 AS revenue WHERE t = @p0', parameters: ['acme'] }, { timeoutMs: 5000, maxRows: 100 });
    expect(res.columns).toEqual(['revenue']);
    expect(res.rows).toEqual([['4200']]);

    const mockAuthFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'ya29.mock' }), { status: 200 }))
      .mockResolvedValueOnce(new Response('denied', { status: 403 }));
    const session = await openBigQuerySession(target, mockAuthFetch);
    const findings = await checkReadOnly(session);
    expect(findings).toEqual([]);
  });

  it('executes queries and fails closed on writable Snowflake & ClickHouse accounts', async () => {
    const sfFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ resultSetMetaData: { rowType: [{ name: 'revenue' }] }, data: [['99']] }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok' }), { status: 200 })); // writable probe succeeds -> rejected!

    const sfTarget = { host: 'org.snowflakecomputing.com', database: 'DB', schema: 'PUBLIC', warehouse: 'WH', user: 'RO', token: 'pat' };
    const sfConn = createSnowflakeConnector(sfTarget, sfFetch);
    const sfRes = await sfConn.execute({ sql: 'SELECT 99', parameters: ['acme'] }, { timeoutMs: 5000, maxRows: 10 });
    expect(sfRes.rows).toEqual([['99']]);

    const sfSession = await openSnowflakeSession(sfTarget, sfFetch);
    const sfFindings = await checkReadOnly(sfSession);
    expect(sfFindings[0]?.code).toBe('ddl_probe_allowed');

    const chFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ meta: [{ name: 'n' }], data: [[7]] }), { status: 200 }))
      .mockResolvedValueOnce(new Response('permission denied', { status: 403 }));

    const chTarget = { host: 'ch.example.com', port: 8443, database: 'default', user: 'ro', password: 'pw', tls: true };
    const chConn = createClickHouseConnector(chTarget, chFetch);
    const chRes = await chConn.execute({ sql: 'SELECT 7 AS n', parameters: [] }, { timeoutMs: 5000, maxRows: 10 });
    expect(chRes.rows).toEqual([[7]]);

    const chSession = await openClickHouseSession(chTarget, chFetch);
    const chFindings = await checkReadOnly(chSession);
    expect(chFindings).toEqual([]);
  });
});
