'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { describeError } from './api';
import { Plus, Table2 } from 'lucide-react';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { TableCell, TableRow } from '@noesis/ui/components/table';
import { Badge, ListTable, PageHeader, dangerButton } from './console-ui';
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

  const newLink = (
    <Link href={`/app/${slug}/datasets/new`} data-testid="new-dataset" className={buttonClass}>
      <Plus aria-hidden="true" />
      New dataset
    </Link>
  );

  return (
    <section data-testid="datasets-page">
      <PageHeader
        title="Datasets"
        description="A dataset describes one table: its dimensions, measures and tenant column."
        actions={editable ? newLink : null}
      />
      {actionError ? (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}
      <ResourceView state={state} reload={reload} loadingLabel="Loading datasets">
        {(items) =>
          items.length === 0 ? (
            <EmptyState
              icon={Table2}
              title="No datasets yet"
              action={
                editable ? (
                  <Link href={`/app/${slug}/datasets/new`} className={buttonClass}>
                    New dataset
                  </Link>
                ) : undefined
              }
            >
              Pick a table from a datasource to create your first dataset.
            </EmptyState>
          ) : (
            <ListTable
              caption="Datasets"
              testId="dataset-list"
              columns={[
                { label: 'Name' },
                { label: 'Source table', hideOnMobile: true },
                { label: 'Fields', hideOnMobile: true, className: 'text-right' },
                { label: 'Embedding' },
                { label: 'Actions', srOnly: true, className: 'w-24' },
              ]}
            >
              {items.map((d) => (
                <TableRow key={d.id} data-testid="dataset-row">
                  <TableCell className="px-4 py-3">
                    <Link
                      href={`/app/${slug}/datasets/${d.id}`}
                      className="inline-flex min-h-6 items-center rounded-sm font-medium text-foreground underline-offset-2 hover:underline"
                    >
                      {d.name}
                    </Link>
                  </TableCell>
                  <TableCell className="hidden px-4 py-3 font-mono text-small text-muted-foreground sm:table-cell">
                    {d.source.schema}.{d.source.table}
                  </TableCell>
                  <TableCell className="hidden px-4 py-3 text-right text-muted-foreground tabular-nums sm:table-cell">
                    {d.dimensions.length} dimensions · {d.measures.length} measures
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <Badge tone={d.embeddable ? 'ok' : 'neutral'}>
                      {d.embeddable ? 'embeddable' : 'not embeddable'}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    {editable ? (
                      <button type="button" onClick={() => void remove(d.id, d.name)} className={dangerButton}>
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
