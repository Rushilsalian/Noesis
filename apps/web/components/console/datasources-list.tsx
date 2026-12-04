'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { DatasourceSummary } from '@noesis/shared';
import { describeError } from './api';
import { Badge, PageHeader, dangerButton, secondaryButton } from './console-ui';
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

  return (
    <section data-testid="datasources-page">
      <PageHeader
        title="Datasources"
        description="Read-only connections to the databases your dashboards query."
        actions={
          editable ? (
            <>
              {!hasDemo ? (
                <button
                  type="button"
                  data-testid="add-demo-datasource"
                  onClick={() => void addDemo()}
                  disabled={busy || state.status === 'loading'}
                  className={secondaryButton}
                >
                  {busy ? 'Adding…' : 'Add demo data'}
                </button>
              ) : null}
              <Link href={`/app/${slug}/datasources/new`} data-testid="new-datasource" className={buttonClass}>
                New datasource
              </Link>
            </>
          ) : null
        }
      />
      {actionError ? (
        <p role="alert" className="mb-4 text-sm text-danger">
          {actionError}
        </p>
      ) : null}
      <ResourceView state={state} reload={reload} loadingLabel="Loading datasources">
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No datasources yet">
              {editable
                ? 'Add the built-in demo data to try Embed, or connect your own read-only database.'
                : 'An editor needs to connect a datasource.'}
            </EmptyState>
          ) : (
            <ul className="flex flex-col gap-3" data-testid="datasource-list">
              {items.map((ds) => (
                <li
                  key={ds.id}
                  data-testid="datasource-row"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-4"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/app/${slug}/datasources/${ds.id}`}
                      className="font-medium underline-offset-2 hover:underline"
                    >
                      {ds.name}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {TYPE_LABELS[ds.config.type]}
                      {ds.config.type !== 'demo' ? ` · ${ds.config.host}:${ds.config.port}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={statusTone(ds.status)} testId="datasource-status">
                      {ds.status}
                    </Badge>
                    {editable ? (
                      <button type="button" onClick={() => void remove(ds)} className={dangerButton}>
                        Delete
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      </ResourceView>
    </section>
  );
}
