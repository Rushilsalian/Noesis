'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { DatasourceSummary } from '@noesis/shared';
import { describeError } from './api';
import { Database, Plus } from 'lucide-react';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Button } from '@noesis/ui/components/button';
import { TableCell, TableRow } from '@noesis/ui/components/table';
import { Badge, ListTable, PageHeader, dangerButton } from './console-ui';
import { buildDemoDatasourceRequest, TYPE_LABELS } from './datasource-logic';
import { datasourcesApi } from './resources';
import { EmptyState, ResourceView, useResource } from './use-resource';
import { buttonClass } from '../ui';

export function statusTone(s: DatasourceSummary['status']): 'ok' | 'bad' | 'neutral' {
  return s === 'active' ? 'ok' : s === 'error' ? 'bad' : 'neutral';
}

export function DatasourcesList({
  slug,
  workspaceId,
  editable,
}: {
  slug: string;
  workspaceId: string;
  editable: boolean;
}): ReactNode {
  const { state, reload } = useResource(() => datasourcesApi.list(workspaceId));
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function addDemo() {
    setBusy(true);
    setActionError(null);
    const r = await datasourcesApi.create(buildDemoDatasourceRequest(workspaceId));
    setBusy(false);
    if (!r.ok) setActionError(describeError(r.error));
    else reload();
  }

  async function remove(ds: DatasourceSummary) {
    if (!window.confirm(`Delete datasource "${ds.name}"?`)) return;
    setActionError(null);
    const r = await datasourcesApi.remove(ds.id);
    if (!r.ok) setActionError(describeError(r.error));
    else reload();
  }

  const hasDemo = state.status === 'ready' && state.data.some((d) => d.config.type === 'demo');

  const demoButton = (testId: boolean) => (
    <Button
      type="button"
      variant="outline"
      {...(testId ? { 'data-testid': 'add-demo-datasource' } : {})}
      onClick={() => void addDemo()}
      disabled={busy || state.status === 'loading'}
    >
      {busy ? 'Adding…' : 'Add demo data'}
    </Button>
  );

  return (
    <section data-testid="datasources-page">
      <PageHeader
        title="Datasources"
        description="Read-only connections to the databases your dashboards query."
        actions={
          editable ? (
            <>
              {!hasDemo ? demoButton(true) : null}
              <Link href={`/app/${slug}/datasources/new`} data-testid="new-datasource" className={buttonClass}>
                <Plus aria-hidden="true" />
                New datasource
              </Link>
            </>
          ) : null
        }
      />
      {actionError ? (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}
      <ResourceView state={state} reload={reload} loadingLabel="Loading datasources">
        {(items) =>
          items.length === 0 ? (
            <EmptyState
              icon={Database}
              title="No datasources yet"
              action={
                editable ? (
                  <Link href={`/app/${slug}/datasources/new`} className={buttonClass}>
                    New datasource
                  </Link>
                ) : undefined
              }
            >
              {editable
                ? 'Add the built-in demo data to try Embed, or connect your own read-only database.'
                : 'An editor needs to connect a datasource.'}
              {editable ? <div className="mt-3">{demoButton(false)}</div> : null}
            </EmptyState>
          ) : (
            <ListTable
              caption="Datasources"
              testId="datasource-list"
              columns={[
                { label: 'Name' },
                { label: 'Connection', hideOnMobile: true },
                { label: 'Status' },
                { label: 'Actions', srOnly: true, className: 'w-24' },
              ]}
            >
              {items.map((ds) => (
                <TableRow key={ds.id} data-testid="datasource-row">
                  <TableCell className="px-4 py-3">
                    <Link
                      href={`/app/${slug}/datasources/${ds.id}`}
                      className="inline-flex min-h-6 items-center rounded-sm font-medium text-foreground underline-offset-2 hover:underline"
                    >
                      {ds.name}
                    </Link>
                  </TableCell>
                  <TableCell className="hidden px-4 py-3 text-muted-foreground sm:table-cell">
                    {TYPE_LABELS[ds.config.type]}
                    {ds.config.type !== 'demo' ? (
                      <span className="font-mono text-small">{` · ${ds.config.host}:${ds.config.port}`}</span>
                    ) : null}
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <Badge tone={statusTone(ds.status)} testId="datasource-status">
                      {ds.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    {editable ? (
                      <button type="button" onClick={() => void remove(ds)} className={dangerButton}>
                        Delete
                      </button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </ListTable>
          )
        }
      </ResourceView>
    </section>
  );
}
