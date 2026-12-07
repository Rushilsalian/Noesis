'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { CreateDashboardRequest } from '@noesis/shared';
import { describeError } from './api';
import { LayoutDashboard, Plus } from 'lucide-react';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Button, buttonVariants } from '@noesis/ui/components/button';
import { TableCell, TableRow } from '@noesis/ui/components/table';
import { Badge, ListTable, PageHeader, dangerButton } from './console-ui';
import { AiDashboardDrawer } from './ai-dashboard-drawer';
import { dashboardsApi } from './resources';
import { EmptyState, ResourceView, useResource } from './use-resource';
import { inputClass } from '../ui';

export function DashboardsList({
  slug,
  workspaceId,
  editable,
}: {
  slug: string;
  workspaceId: string;
  editable: boolean;
}): ReactNode {
  const router = useRouter();
  const { state, reload } = useResource(() => dashboardsApi.list(workspaceId));
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = CreateDashboardRequest.safeParse({ workspaceId, name });
    if (!parsed.success) {
      setError('Enter a name for the dashboard.');
      return;
    }
    setBusy(true);
    const r = await dashboardsApi.create(parsed.data);
    setBusy(false);
    if (!r.ok) {
      setError(describeError(r.error));
      return;
    }
    router.push(`/app/${slug}/dashboards/${r.data.id}`);
  }

  async function remove(id: string, label: string) {
    if (!window.confirm(`Delete dashboard "${label}"?`)) return;
    setError(null);
    const r = await dashboardsApi.remove(id);
    if (!r.ok) setError(describeError(r.error));
    else reload();
  }

  return (
    <section data-testid="dashboards-page">
      <PageHeader title="Dashboards" description="Build charts from your datasets and publish them for embedding." />
      {editable ? (
        <form onSubmit={(e) => void create(e)} className="mb-6 flex flex-wrap items-end gap-3" noValidate>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-dashboard-name" className="text-sm font-medium text-foreground">
              New dashboard
            </label>
            <input
              id="new-dashboard-name"
              data-testid="new-dashboard-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Sales overview"
              className={`${inputClass} sm:!w-72`}
            />
          </div>
          <Button type="submit" disabled={busy} data-testid="create-dashboard">
            <Plus aria-hidden="true" />
            {busy ? 'Creating…' : 'Create dashboard'}
          </Button>
        </form>
      ) : null}
      {editable ? (
        <AiDashboardDrawer
          workspaceId={workspaceId}
          onCreated={(id) => router.push(`/app/${slug}/dashboards/${id}`)}
        />
      ) : null}
      {error ? (
        <Alert variant="destructive" data-testid="form-error" className="mb-4">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <ResourceView state={state} reload={reload} loadingLabel="Loading dashboards">
        {(items) =>
          items.length === 0 ? (
            <EmptyState icon={LayoutDashboard} title="No dashboards yet">
              {editable ? 'Name your first dashboard above to get started.' : 'An editor has not created any dashboards.'}
            </EmptyState>
          ) : (
            <ListTable
              caption="Dashboards"
              testId="dashboard-list"
              columns={[
                { label: 'Name' },
                { label: 'Status' },
                { label: 'Actions', srOnly: true, className: 'w-40' },
              ]}
            >
              {items.map((d) => (
                <TableRow key={d.id} data-testid="dashboard-row">
                  <TableCell className="px-4 py-3">
                    <Link
                      href={editable ? `/app/${slug}/dashboards/${d.id}` : `/app/${slug}/dashboards/${d.id}/view`}
                      className="inline-flex min-h-6 items-center rounded-sm font-medium text-foreground underline-offset-2 hover:underline"
                    >
                      {d.name}
                    </Link>
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <Badge tone={d.status === 'published' ? 'ok' : 'neutral'}>{d.status}</Badge>
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/app/${slug}/dashboards/${d.id}/view`}
                        className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                      >
                        View
                      </Link>
                      {editable ? (
                        <button type="button" onClick={() => void remove(d.id, d.name)} className={dangerButton}>
                          Delete
                        </button>
                      ) : null}
                    </div>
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
