'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { describeError } from './api';
import { Badge, PageHeader, dangerButton } from './console-ui';
import { datasetsApi } from './resources';
import { EmptyState, ResourceView, useResource } from './use-resource';
import { buttonClass } from '../ui';

export function DatasetsList({
  slug,
  workspaceId,
  editable,
}: {
  slug: string;
  workspaceId: string;
  editable: boolean;
}): ReactNode {
  const { state, reload } = useResource(() => datasetsApi.list(workspaceId));
  const [actionError, setActionError] = useState<string | null>(null);

  async function remove(id: string, name: string) {
    if (!window.confirm(`Delete dataset "${name}"?`)) return;
    setActionError(null);
    const r = await datasetsApi.remove(id);
    if (!r.ok) setActionError(describeError(r.error));
    else reload();
  }

  return (
    <section data-testid="datasets-page">
      <PageHeader
        title="Datasets"
        description="A dataset describes one table: its dimensions, measures and tenant column."
        actions={
          editable ? (
            <Link href={`/app/${slug}/datasets/new`} data-testid="new-dataset" className={buttonClass}>
              New dataset
            </Link>
          ) : null
        }
      />
      {actionError ? (
        <p role="alert" className="mb-4 text-sm text-danger">
          {actionError}
        </p>
      ) : null}
      <ResourceView state={state} reload={reload} loadingLabel="Loading datasets">
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No datasets yet">
              Pick a table from a datasource to create your first dataset.
            </EmptyState>
          ) : (
            <ul className="flex flex-col gap-3" data-testid="dataset-list">
              {items.map((d) => (
                <li
                  key={d.id}
                  data-testid="dataset-row"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-4"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/app/${slug}/datasets/${d.id}`}
                      className="font-medium underline-offset-2 hover:underline"
                    >
                      {d.name}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {d.source.schema}.{d.source.table} · {d.dimensions.length} dimensions · {d.measures.length}{' '}
                      measures
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={d.embeddable ? 'ok' : 'neutral'}>
                      {d.embeddable ? 'embeddable' : 'not embeddable'}
                    </Badge>
                    {editable ? (
                      <button type="button" onClick={() => void remove(d.id, d.name)} className={dangerButton}>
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
