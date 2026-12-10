'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { canAcceptWriteAccess, type SchemaResponse, type TestDatasourceResponse } from '@noesis/shared';
import type { ClientError } from './api';
import { Database, PlugZap } from 'lucide-react';
import { Button, buttonVariants } from '@noesis/ui/components/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@noesis/ui/components/table';
import { Badge, Crumbs, PageHeader } from './console-ui';
import {
  formatDatasourceSubtitle,
  readOnlyVerdict,
  selectableTables,
} from './datasource-logic';
import { statusTone } from './datasources-list';
import { datasourcesApi } from './resources';
import { EmptyState, ErrorState, LoadingState, ResourceView, useResource } from './use-resource';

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
  const [ackBusy, setAckBusy] = useState(false);
  const [ackError, setAckError] = useState<ClientError | null>(null);

  /** Sets or clears the write-access acknowledgement, then re-tests (the change resets status to pending). */
  async function setWriteAccess(accept: boolean) {
    setAckBusy(true);
    setAckError(null);
    const r = await datasourcesApi.update(datasourceId, { acceptWriteAccess: accept });
    setAckBusy(false);
    if (!r.ok) {
      setAckError(r.error);
      return;
    }
    await runTest();
  }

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
      {ds.state.status !== 'ready' ? (
        <PageHeader
          breadcrumb={<Crumbs items={[{ label: 'Datasources', href: `/app/${slug}/datasources` }, { label: 'Datasource' }]} />}
          title="Datasource"
        />
      ) : null}
      <ResourceView state={ds.state} reload={ds.reload} loadingLabel="Loading datasource">
        {(d) => (
          <>
            <PageHeader
              breadcrumb={<Crumbs items={[{ label: 'Datasources', href: `/app/${slug}/datasources` }, { label: d.name }]} />}
              title={d.name}
              description={formatDatasourceSubtitle(d.config)}
              actions={
                <>
                  <Badge tone={statusTone(d.status)} testId="datasource-status">
                    {d.status}
                  </Badge>
                  {editable ? (
                    <Button type="button" data-testid="test-connection" onClick={() => void runTest()} disabled={testing}>
                      <PlugZap aria-hidden="true" />
                      {testing ? 'Testing…' : 'Test connection'}
                    </Button>
                  ) : null}
                </>
              }
            />
            {d.lastTestedAt ? (
              <p className="mb-4 text-muted-foreground">
                Last tested {new Date(d.lastTestedAt).toLocaleString()}
                {d.lastErrorCode ? ` · last error: ${d.lastErrorCode}` : ''}
              </p>
            ) : (
              <p className="mb-4 text-muted-foreground">Not tested yet. Test the connection before using it.</p>
            )}
            {testing ? <LoadingState label="Testing connection" /> : null}
            {testError ? <ErrorState error={testError} onRetry={() => void runTest()} /> : null}
            {testResult ? <TestPanel result={testResult} /> : null}
            {ackError ? <ErrorState error={ackError} onRetry={() => setAckError(null)} /> : null}
            {editable && canAcceptWriteAccess(d.config.type) && !d.writeAccessAccepted && testResult && !testResult.readOnly.ok ? (
              <div className="mb-4 flex flex-col gap-2 rounded-lg border border-warning/50 p-4" data-testid="accept-write-access">
                <p className="font-medium">Use this login anyway?</p>
                <p className="text-sm text-muted-foreground">
                  Noesis will run every query in a transaction that is rolled back, so it never changes your data. The
                  stored password still grants write access; a read-only login is safer. Requires the admin role.
                </p>
                <div>
                  <Button type="button" variant="outline" data-testid="accept-write-access-button" disabled={ackBusy || testing} onClick={() => void setWriteAccess(true)}>
                    {ackBusy ? 'Saving…' : 'Accept write access and re-test'}
                  </Button>
                </div>
              </div>
            ) : null}
            {d.writeAccessAccepted ? (
              <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-warning/50 p-4" data-testid="write-access-accepted">
                <Badge tone="warn">Write access accepted</Badge>
                <span className="flex-1 text-sm text-muted-foreground">
                  The login may write; Noesis rolls back every query.
                </span>
                {editable ? (
                  <Button type="button" variant="outline" data-testid="revoke-write-access" disabled={ackBusy || testing} onClick={() => void setWriteAccess(false)}>
                    Require read-only
                  </Button>
                ) : null}
              </div>
            ) : null}
            <h2 className="mb-3 mt-8 text-h3 text-foreground">Schema</h2>
            {d.status === 'active' ? (
              <SchemaBrowser slug={slug} datasourceId={d.id} isDemo={d.config.type === 'demo'} editable={editable} />
            ) : (
              <EmptyState icon={Database} title="Test the connection to browse tables">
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
  const verdict = readOnlyVerdict({ ...result.readOnly, writeAccessAccepted: result.writeAccessAccepted });
  return (
    <div
      role="status"
      data-testid="test-result"
      className="mb-4 flex flex-col gap-2 rounded-lg border bg-card p-4"
    >
      <p>
        <Badge tone={result.ok ? 'ok' : 'bad'} testId="test-connection-verdict">
          {result.ok ? 'Connected' : 'Connection failed'}
        </Badge>{' '}
        {result.latencyMs} ms{result.serverVersion ? ` · ${result.serverVersion}` : ''}
      </p>
      <p>
        <Badge tone={verdict.tone} testId="readonly-verdict">
          {result.readOnly.ok ? 'Read-only' : 'Not read-only'}
        </Badge>{' '}
        {verdict.title}
      </p>
      {result.readOnly.findings.length > 0 ? (
        <ul className={`list-disc pl-5 ${result.writeAccessAccepted ? 'text-warning' : 'text-danger'}`} data-testid="readonly-findings">
          {result.readOnly.findings.map((f) => (
            <li key={f.code}>
              <code className="font-mono text-small">{f.code}</code>: {f.message}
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
                <p role="status" className="mb-2 text-muted-foreground">
                  The schema is large; only the first tables are shown.
                </p>
              ) : null}
              <ul className="flex flex-col gap-2">
                {tables.map((t) => (
                  <li key={`${t.schema}.${t.name}`} data-testid="schema-table" className="rounded-lg border bg-card">
                    <details>
                      <summary className="flex min-h-10 cursor-pointer flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring">
                        <span className="font-medium">
                          <span className="font-mono text-small">{t.schema}.{t.name}</span>{' '}<span className="text-small font-normal text-muted-foreground">({t.kind}, {t.columns.length} columns)</span>
                        </span>
                      </summary>
                      <div className="border-t px-3 py-2">
                        <Table>
                          <caption className="sr-only">Columns of {t.name}</caption>
                          <TableHeader>
                            <TableRow className="hover:bg-transparent">
                              <TableHead scope="col">Column</TableHead>
                              <TableHead scope="col">Type</TableHead>
                              <TableHead scope="col">Nullable</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {t.columns.map((c) => (
                              <TableRow key={c.name}>
                                <TableCell className="px-2 py-1 font-mono text-small">{c.name}</TableCell>
                                <TableCell className="px-2 py-1 font-mono text-small text-muted-foreground">{c.dataType}</TableCell>
                                <TableCell className="px-2 py-1 text-muted-foreground">{c.nullable ? 'yes' : 'no'}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                        {editable ? (
                          <Link
                            href={`/app/${slug}/datasets/new?datasource=${datasourceId}&schema=${encodeURIComponent(t.schema)}&table=${encodeURIComponent(t.name)}`}
                            data-testid="create-dataset-from-table"
                            className={`${buttonVariants({ variant: "outline" })} mt-3`}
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

