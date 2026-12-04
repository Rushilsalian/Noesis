'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { SchemaResponse, TestDatasourceResponse } from '@noesis/shared';
import type { ClientError } from './api';
import { Badge, PageHeader, secondaryButton } from './console-ui';
import { TYPE_LABELS, readOnlyVerdict, selectableTables } from './datasource-logic';
import { statusTone } from './datasources-list';
import { datasourcesApi } from './resources';
import { EmptyState, ErrorState, LoadingState, ResourceView, useResource } from './use-resource';
import { buttonClass } from '../ui';

export function DatasourceDetail({
  slug,
  datasourceId,
  editable,
}: {
  slug: string;
  datasourceId: string;
  editable: boolean;
}): ReactNode {
  const ds = useResource(() => datasourcesApi.get(datasourceId));
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestDatasourceResponse | null>(null);
  const [testError, setTestError] = useState<ClientError | null>(null);

  async function runTest() {
    setTesting(true);
    setTestError(null);
    const r = await datasourcesApi.test(datasourceId);
    setTesting(false);
    if (r.ok) setTestResult(r.data);
    else setTestError(r.error);
    // The test updates the stored status; refresh the summary either way.
    ds.reload();
  }

  return (
    <section data-testid="datasource-detail">
      <ResourceView state={ds.state} reload={ds.reload} loadingLabel="Loading datasource">
        {(d) => (
          <>
            <PageHeader
              title={d.name}
              description={`${TYPE_LABELS[d.config.type]}${
                d.config.type !== 'demo' ? ` · ${d.config.host}:${d.config.port} / ${d.config.database}` : ''
              }`}
              actions={
                <>
                  <Badge tone={statusTone(d.status)} testId="datasource-status">
                    {d.status}
                  </Badge>
                  {editable ? (
                    <button
                      type="button"
                      data-testid="test-connection"
                      onClick={() => void runTest()}
                      disabled={testing}
                      className={buttonClass}
                    >
                      {testing ? 'Testing…' : 'Test connection'}
                    </button>
                  ) : null}
                </>
              }
            />
            {d.lastTestedAt ? (
              <p className="mb-4 text-sm text-muted-foreground">
                Last tested {new Date(d.lastTestedAt).toLocaleString()}
                {d.lastErrorCode ? ` · last error: ${d.lastErrorCode}` : ''}
              </p>
            ) : (
              <p className="mb-4 text-sm text-muted-foreground">Not tested yet. Test the connection before using it.</p>
            )}
            {testing ? <LoadingState label="Testing connection" /> : null}
            {testError ? <ErrorState error={testError} onRetry={() => void runTest()} /> : null}
            {testResult ? <TestPanel result={testResult} /> : null}
            <h2 className="mb-3 mt-8 text-lg font-semibold">Schema</h2>
            {d.status === 'active' ? (
              <SchemaBrowser slug={slug} datasourceId={d.id} isDemo={d.config.type === 'demo'} editable={editable} />
            ) : (
              <EmptyState title="Test the connection to browse tables">
                The schema browser is available once the datasource is active.
              </EmptyState>
            )}
          </>
        )}
      </ResourceView>
    </section>
  );
}

function TestPanel({ result }: { result: TestDatasourceResponse }): ReactNode {
  const verdict = readOnlyVerdict(result.readOnly);
  return (
    <div
      role="status"
      data-testid="test-result"
      className="mb-4 flex flex-col gap-2 rounded-md border border-border p-4"
    >
      <p className="text-sm">
        <Badge tone={result.ok ? 'ok' : 'bad'} testId="test-connection-verdict">
          {result.ok ? 'Connected' : 'Connection failed'}
        </Badge>{' '}
        {result.latencyMs} ms{result.serverVersion ? ` · ${result.serverVersion}` : ''}
      </p>
      <p className="text-sm">
        <Badge tone={verdict.tone} testId="readonly-verdict">
          {result.readOnly.ok ? 'Read-only' : 'Not read-only'}
        </Badge>{' '}
        {verdict.title}
      </p>
      {result.readOnly.findings.length > 0 ? (
        <ul className="list-disc pl-5 text-sm text-danger" data-testid="readonly-findings">
          {result.readOnly.findings.map((f) => (
            <li key={f.code}>
              <code>{f.code}</code>: {f.message}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function SchemaBrowser({
  slug,
  datasourceId,
  isDemo,
  editable,
}: {
  slug: string;
  datasourceId: string;
  isDemo: boolean;
  editable: boolean;
}): ReactNode {
  const schema = useResource(() => datasourcesApi.schema(datasourceId));
  return (
    <div data-testid="schema-browser">
      <ResourceView state={schema.state} reload={schema.reload} loadingLabel="Loading schema">
        {(s: SchemaResponse) => {
          const tables = selectableTables(s, isDemo);
          if (tables.length === 0) {
            return <EmptyState title="No tables found">This database has no tables or views visible to the user.</EmptyState>;
          }
          return (
            <>
              {s.truncated ? (
                <p role="status" className="mb-2 text-sm text-muted-foreground">
                  The schema is large; only the first tables are shown.
                </p>
              ) : null}
              <ul className="flex flex-col gap-2">
                {tables.map((t) => (
                  <li key={`${t.schema}.${t.name}`} data-testid="schema-table" className="rounded-md border border-border">
                    <details>
                      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-3 py-2">
                        <span className="font-medium">
                          {t.schema}.{t.name} <span className="text-xs text-muted-foreground">({t.kind}, {t.columns.length} columns)</span>
                        </span>
                      </summary>
                      <div className="border-t border-border px-3 py-2">
                        <table className="w-full text-left text-sm">
                          <caption className="sr-only">Columns of {t.name}</caption>
                          <thead>
                            <tr className="text-muted-foreground">
                              <th scope="col" className="py-1 pr-3 font-normal">Column</th>
                              <th scope="col" className="py-1 pr-3 font-normal">Type</th>
                              <th scope="col" className="py-1 font-normal">Nullable</th>
                            </tr>
                          </thead>
                          <tbody>
                            {t.columns.map((c) => (
                              <tr key={c.name}>
                                <td className="py-0.5 pr-3 font-mono">{c.name}</td>
                                <td className="py-0.5 pr-3">{c.dataType}</td>
                                <td className="py-0.5">{c.nullable ? 'yes' : 'no'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {editable ? (
                          <Link
                            href={`/app/${slug}/datasets/new?datasource=${datasourceId}&schema=${encodeURIComponent(t.schema)}&table=${encodeURIComponent(t.name)}`}
                            data-testid="create-dataset-from-table"
                            className={`${secondaryButton} mt-3 inline-block`}
                          >
                            Create dataset from this table
                          </Link>
                        ) : null}
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            </>
          );
        }}
      </ResourceView>
    </div>
  );
}

