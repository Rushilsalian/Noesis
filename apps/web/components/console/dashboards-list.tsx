'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { CreateDashboardRequest } from '@noesis/shared';
import { describeError } from './api';
import { Badge, PageHeader, dangerButton } from './console-ui';
import { dashboardsApi } from './resources';
import { EmptyState, ResourceView, useResource } from './use-resource';
import { buttonClass, inputClass } from '../ui';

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
          <div className="flex flex-col gap-1">
            <label htmlFor="new-dashboard-name" className="text-sm font-medium">
              New dashboard
            </label>
            <input
              id="new-dashboard-name"
              data-testid="new-dashboard-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Sales overview"
              className={`${inputClass} !w-72`}
            />
          </div>
          <button type="submit" disabled={busy} data-testid="create-dashboard" className={buttonClass}>
            {busy ? 'Creating…' : 'Create dashboard'}
          </button>
        </form>
      ) : null}
      {error ? (
        <p role="alert" data-testid="form-error" className="mb-4 text-sm text-danger">
          {error}
        </p>
      ) : null}
      <ResourceView state={state} reload={reload} loadingLabel="Loading dashboards">
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No dashboards yet">
              {editable ? 'Name your first dashboard above to get started.' : 'An editor has not created any dashboards.'}
            </EmptyState>
          ) : (
            <ul className="flex flex-col gap-3" data-testid="dashboard-list">
              {items.map((d) => (
                <li
                  key={d.id}
                  data-testid="dashboard-row"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-4"
                >
                  <div className="min-w-0">
                    <Link
                      href={editable ? `/app/${slug}/dashboards/${d.id}` : `/app/${slug}/dashboards/${d.id}/view`}
                      className="font-medium underline-offset-2 hover:underline"
                    >
                      {d.name}
                    </Link>
                    {d.charts || d.chartCount !== undefined ? (
                      <p className="text-sm text-muted">{d.charts?.length ?? d.chartCount} charts</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={d.status === 'published' ? 'ok' : 'neutral'}>{d.status}</Badge>
                    <Link href={`/app/${slug}/dashboards/${d.id}/view`} className="text-sm underline">
                      View
                    </Link>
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
