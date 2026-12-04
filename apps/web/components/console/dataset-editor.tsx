'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { NoesisChart } from '@noesis/charts';
import type { ChartSpec, Dataset, DatasourceSummary, MeasureAgg, PreviewTenant, QueryResult } from '@noesis/shared';
import { describeError, type ApiResult, type ClientError } from './api';
import { Check, Database, Table2 } from 'lucide-react';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Button, buttonVariants } from '@noesis/ui/components/button';
import { Badge, Crumbs, Field, PageHeader, checkClass, selectClass, useChartTheme } from './console-ui';
import { selectableTables, type TableOption } from './datasource-logic';
import {
  buildCreateDatasetRequest,
  buildUpdateDatasetRequest,
  draftFromDataset,
  draftFromTable,
  type ColumnDraft,
  type DatasetDraft,
  type DraftIssue,
} from './dataset-logic';
import { datasetsApi, datasourcesApi, queryApi } from './resources';
import { TenantPicker } from './tenant-picker';
import { EmptyState, ErrorState, LoadingState, ResourceView, useKeyedQuery, useResource } from './use-resource';
import { inputClass } from '../ui';

export interface EditorData {
  dataset: Dataset | null;
  /** Null for viewers: the datasource and schema routes are editor-only. */
  datasource: DatasourceSummary | null;
  tables: TableOption[];
  table: TableOption | null;
}

export interface DatasetEditorProps {
  slug: string;
  workspaceId: string;
  editable: boolean;
  datasetId?: string;
  initial?: { datasourceId?: string | undefined; schema?: string | undefined; table?: string | undefined };
}

export async function loadEditor(p: DatasetEditorProps): Promise<ApiResult<EditorData | { pickDatasource: true }>> {
  let dataset: Dataset | null = null;
  let datasourceId = p.initial?.datasourceId;
  if (p.datasetId) {
    const r = await datasetsApi.get(p.datasetId);
    if (!r.ok) return r;
    dataset = r.data;
    datasourceId = r.data.datasourceId;
  }
  if (dataset && !p.editable) {
    // Viewers may read datasets but not datasources or schemas (editor-only routes).
    return { ok: true, status: 200, data: { dataset, datasource: null, tables: [], table: null } };
  }
  if (!datasourceId) return { ok: true, status: 200, data: { pickDatasource: true } };
  const ds = await datasourcesApi.get(datasourceId);
  if (!ds.ok) return ds;
  const schema = await datasourcesApi.schema(datasourceId);
  if (!schema.ok) return schema;
  const tables = selectableTables(schema.data, ds.data.config.type === 'demo');
  const ref = dataset ? { schema: dataset.source.schema, name: dataset.source.table } : p.initial?.schema && p.initial.table ? { schema: p.initial.schema, name: p.initial.table } : null;
  const table = ref ? (tables.find((t) => t.schema === ref.schema && t.name === ref.name) ?? null) : null;
  return { ok: true, status: 200, data: { dataset, datasource: ds.data, tables, table } };
}

export function DatasetEditor(props: DatasetEditorProps): ReactNode {
  const { state, reload, setData } = useResource(() => loadEditor(props));
  return (
    <section data-testid="dataset-editor-page">
      <ResourceView state={state} reload={reload} loadingLabel="Loading dataset">
        {(data) => {
          if ('pickDatasource' in data) return <DatasourcePicker slug={props.slug} workspaceId={props.workspaceId} />;
          if (!data.table && !data.dataset) {
            return <TablePicker slug={props.slug} data={data} />;
          }
          return (
            <EditorForm
              key={`${data.dataset?.id ?? 'new'}:${data.dataset?.version ?? 0}`}
              {...props}
              data={data}
              onSaved={(ds) => setData({ ...data, dataset: ds })}
            />
          );
        }}
      </ResourceView>
    </section>
  );
}

function DatasourcePicker({ slug, workspaceId }: { slug: string; workspaceId: string }): ReactNode {
  const { state, reload } = useResource(() => datasourcesApi.list(workspaceId));
  return (
    <>
      <PageHeader
        breadcrumb={<Crumbs items={[{ label: 'Datasets', href: `/app/${slug}/datasets` }, { label: 'New dataset' }]} />}
        title="New dataset"
        description="Step 1 of 2: choose a datasource."
      />
      <ResourceView state={state} reload={reload} loadingLabel="Loading datasources">
        {(items) => {
          const active = items.filter((d) => d.status === 'active');
          if (active.length === 0) {
            return (
              <EmptyState
                icon={Database}
                title="No active datasources"
                action={
                  <Link href={`/app/${slug}/datasources`} className={buttonVariants()}>
                    Go to datasources
                  </Link>
                }
              >
                Add and test a datasource first.
              </EmptyState>
            );
          }
          return (
            <ul className="flex flex-col gap-2" data-testid="datasource-choices">
              {active.map((d) => (
                <li key={d.id}>
                  <Link
                    href={`/app/${slug}/datasets/new?datasource=${d.id}`}
                    data-testid="choose-datasource"
                    className={choiceClass}
                  >
                    <span className="font-medium">{d.name}</span>
                    <span className="text-small text-muted-foreground">{d.status}</span>
                  </Link>
                </li>
              ))}
            </ul>
          );
        }}
      </ResourceView>
    </>
  );
}

function TablePicker({ slug, data: { datasource, ...data } }: { slug: string; data: EditorData }): ReactNode {
  if (!datasource) return null;
  return (
    <>
      <PageHeader
        breadcrumb={<Crumbs items={[{ label: 'Datasets', href: `/app/${slug}/datasets` }, { label: 'New dataset' }]} />}
        title="New dataset"
        description={`Step 2 of 2: choose a table from ${datasource.name}.`}
      />
      {data.tables.length === 0 ? (
        <EmptyState icon={Table2} title="No tables available">
          {datasource.config.type === 'demo'
            ? 'The demo tables were not found. Try testing the datasource again.'
            : 'This database has no tables or views visible to the user.'}
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-2" data-testid="table-choices">
          {data.tables.map((t) => (
            <li key={`${t.schema}.${t.name}`}>
              <Link
                href={`/app/${slug}/datasets/new?datasource=${datasource.id}&schema=${encodeURIComponent(t.schema)}&table=${encodeURIComponent(t.name)}`}
                data-testid="choose-table"
                className={choiceClass}
              >
                <span className="font-mono text-small font-medium">
                  {t.schema}.{t.name}
                </span>
                <span className="text-small text-muted-foreground">
                  {t.kind}, {t.columns.length} columns
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const choiceClass =
  'flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3 text-foreground outline-none transition-colors hover:bg-accent focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

const AGGS: MeasureAgg[] = ['sum', 'avg', 'min', 'max', 'count', 'count_distinct'];

function EditorForm({
  slug,
  workspaceId,
  editable,
  data,
  onSaved,
}: DatasetEditorProps & { data: EditorData; onSaved: (d: Dataset) => void }): ReactNode {
  const router = useRouter();
  const { dataset, datasource, table } = data;
  const [draft, setDraft] = useState<DatasetDraft>(() =>
    dataset ? draftFromDataset(dataset, table ?? undefined) : draftFromTable(table as TableOption),
  );
  const [issues, setIssues] = useState<DraftIssue[]>([]);
  const [saveError, setSaveError] = useState<ClientError | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const disabled = !editable;

  const setCol = (column: string, patch: Partial<ColumnDraft>) =>
    setDraft((d) => ({ ...d, columns: d.columns.map((c) => (c.column === column ? { ...c, ...patch } : c)) }));

  async function save() {
    setSaveError(null);
    setSaved(false);
    if (dataset) {
      const built = buildUpdateDatasetRequest(dataset.version, draft);
      if (!built.ok) return setIssues(built.issues);
      setIssues([]);
      setSaving(true);
      const r = await datasetsApi.update(dataset.id, built.value);
      setSaving(false);
      if (!r.ok) return setSaveError(r.error);
      setSaved(true);
      onSaved(r.data);
      return;
    }
    const source = table ?? (data.table as TableOption);
    const built = buildCreateDatasetRequest(workspaceId, datasource?.id ?? '', source, draft);
    if (!built.ok) return setIssues(built.issues);
    setIssues([]);
    setSaving(true);
    const r = await datasetsApi.create(built.value);
    setSaving(false);
    if (!r.ok) return setSaveError(r.error);
    router.push(`/app/${slug}/datasets/${r.data.id}`);
    router.refresh();
  }

  const tenantOptions = draft.columns.filter((c) => c.usable);

  return (
    <>
      <PageHeader
        breadcrumb={
          <Crumbs
            items={[{ label: 'Datasets', href: `/app/${slug}/datasets` }, { label: dataset ? dataset.name : 'New dataset' }]}
          />
        }
        title={dataset ? dataset.name : 'New dataset'}
        description={`${datasource?.name ?? 'Datasource'} · ${
          table
            ? `${table.schema}.${table.name}`
            : dataset
              ? `${dataset.source.schema}.${dataset.source.table}`
              : 'table not found'
        }`}
        actions={dataset ? <Badge tone={dataset.embeddable ? 'ok' : 'neutral'}>{dataset.embeddable ? 'embeddable' : 'not embeddable'}</Badge> : null}
      />
      {dataset && !table && editable ? (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>
            The source table was not found in the datasource. Existing fields are kept, but you cannot add new columns.
          </AlertDescription>
        </Alert>
      ) : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex flex-col gap-6"
        data-testid="dataset-form"
        noValidate
      >
        <fieldset disabled={disabled} className="flex flex-col gap-6">
          <Field label="Dataset name">
            {(p) => (
              <input
                id={p.id}
                value={draft.name}
                data-testid="dataset-name"
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                className={inputClass}
              />
            )}
          </Field>

          <div>
            <h2 className="mb-2 text-h3 text-foreground">Columns</h2>
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="w-full min-w-[56rem] text-left text-sm" data-testid="columns-table">
                <caption className="sr-only">Columns and how they are used</caption>
                <thead className="font-mono text-caption tracking-wide text-muted-foreground uppercase">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-medium">Column</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">Use as</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">Field name</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">Label</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {draft.columns.map((c) => (
                    <ColumnRow key={c.column} c={c} onChange={(patch) => setCol(c.column, patch)} />
                  ))}
                </tbody>
              </table>
            </div>
            <label className="mt-3 flex min-h-6 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className={checkClass}
                data-testid="include-row-count"
                checked={draft.includeRowCount}
                onChange={(e) => setDraft((d) => ({ ...d, includeRowCount: e.target.checked }))}
              />
              Add a &quot;Row count&quot; measure
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Tenant column" hint="Every embedded query is filtered by this column.">
              {(p) => (
                <select
                  id={p.id}
                  data-testid="tenant-column"
                  value={draft.tenantColumn}
                  onChange={(e) => {
                    const col = draft.columns.find((c) => c.column === e.target.value);
                    setDraft((d) => ({
                      ...d,
                      tenantColumn: e.target.value,
                      tenantColumnType: col ? tenantTypeOf(col) : '',
                      embeddable: e.target.value === '' ? false : d.embeddable,
                    }));
                  }}
                  className={selectClass}
                >
                  <option value="">None</option>
                  {tenantOptions.map((c) => (
                    <option key={c.column} value={c.column}>
                      {c.column}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Tenant column type">
              {(p) => (
                <select
                  id={p.id}
                  data-testid="tenant-column-type"
                  value={draft.tenantColumnType}
                  disabled={draft.tenantColumn === ''}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, tenantColumnType: e.target.value as DatasetDraft['tenantColumnType'] }))
                  }
                  className={selectClass}
                >
                  <option value="">Select type</option>
                  <option value="string">Text</option>
                  <option value="integer">Integer</option>
                  <option value="uuid">UUID</option>
                </select>
              )}
            </Field>
            <Field label="Cache time (seconds)" hint="0 disables caching. Maximum 86400.">
              {(p) => (
                <input
                  id={p.id}
                  type="number"
                  min={0}
                  max={86400}
                  data-testid="cache-ttl"
                  value={draft.cacheTtlSeconds}
                  onChange={(e) => setDraft((d) => ({ ...d, cacheTtlSeconds: Number(e.target.value) }))}
                  className={inputClass}
                />
              )}
            </Field>
            <div className="flex flex-col justify-end gap-1">
              <label className="flex min-h-6 items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  className={checkClass}
                  data-testid="embeddable-toggle"
                  checked={draft.embeddable}
                  disabled={draft.tenantColumn === '' || draft.tenantColumnType === ''}
                  onChange={(e) => setDraft((d) => ({ ...d, embeddable: e.target.checked }))}
                />
                Embeddable
              </label>
              <p className="text-small text-muted-foreground">
                Requires a tenant column and type. Only embeddable datasets can be published.
              </p>
            </div>
          </div>
        </fieldset>

        {issues.length > 0 ? (
          <Alert variant="destructive" data-testid="dataset-issues">
            <AlertDescription>
              <ul className="list-disc pl-5">
                {issues.slice(0, 8).map((i, n) => (
                  <li key={n}>
                    {i.path ? <span className="font-mono text-small">{i.path}: </span> : ''}
                    {i.message}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : null}
        {saveError ? <ErrorState error={saveError} /> : null}
        {saved ? (
          <p role="status" className="inline-flex items-center gap-1.5 text-success" data-testid="dataset-saved">
            <Check aria-hidden="true" className="size-4" />
            Saved.
          </p>
        ) : null}
        {editable ? (
          <div className="flex items-center gap-2">
            <Button type="submit" disabled={saving} data-testid="save-dataset">
              {saving ? 'Saving…' : dataset ? 'Save changes' : 'Create dataset'}
            </Button>
            <Link href={`/app/${slug}/datasets`} className={buttonVariants({ variant: 'ghost' })}>
              Back to datasets
            </Link>
          </div>
        ) : null}
      </form>

      {dataset ? <PreviewPanel dataset={dataset} workspaceId={workspaceId} /> : (
        <p className="mt-8 text-muted-foreground">Save the dataset to preview its data.</p>
      )}
    </>
  );
}

function tenantTypeOf(c: ColumnDraft): DatasetDraft['tenantColumnType'] {
  const t = c.dataType.toLowerCase();
  if (t.includes('uuid') || t.includes('uniqueidentifier')) return 'uuid';
  if (/(int|serial)/.test(t)) return 'integer';
  return 'string';
}

function ColumnRow({ c, onChange }: { c: ColumnDraft; onChange: (p: Partial<ColumnDraft>) => void }): ReactNode {
  const off = !c.usable || c.role === 'none';
  return (
    <tr className="border-t align-top" data-testid="column-row" data-column={c.column}>
      <th scope="row" className="px-3 py-2 font-mono font-normal">
        {c.column}
        <span className="block text-caption text-muted-foreground">{c.dataType}</span>
      </th>
      <td className="px-3 py-2">
        <select
          aria-label={`Use ${c.column} as`}
          value={c.role}
          disabled={!c.usable}
          onChange={(e) => onChange({ role: e.target.value as ColumnDraft['role'] })}
          className={`${selectClass} !w-auto`}
        >
          <option value="none">Not used</option>
          <option value="dimension">Dimension</option>
          <option value="measure">Measure</option>
        </select>
        {!c.usable ? <span className="block text-caption text-muted-foreground">Unsupported column name</span> : null}
      </td>
      <td className="px-3 py-2">
        <input
          aria-label={`Field name for ${c.column}`}
          value={c.name}
          disabled={off}
          onChange={(e) => onChange({ name: e.target.value })}
          className={`${inputClass} font-mono`}
        />
      </td>
      <td className="px-3 py-2">
        <input
          aria-label={`Label for ${c.column}`}
          value={c.label}
          disabled={off}
          onChange={(e) => onChange({ label: e.target.value })}
          className={inputClass}
        />
      </td>
      <td className="px-3 py-2">
        {c.role === 'dimension' ? (
          <select
            aria-label={`Type of ${c.column}`}
            value={c.dimType}
            onChange={(e) => onChange({ dimType: e.target.value as ColumnDraft['dimType'] })}
            className={`${selectClass} !w-auto`}
          >
            {(['string', 'number', 'date', 'datetime', 'boolean'] as const).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        ) : null}
        {c.role === 'measure' ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={`Aggregation of ${c.column}`}
              value={c.agg}
              onChange={(e) => onChange({ agg: e.target.value as MeasureAgg })}
              className={`${selectClass} !w-auto`}
            >
              {AGGS.filter((a) => a !== 'count').map((a) => (
                <option key={a} value={a}>
                  {a.replace('_', ' ')}
                </option>
              ))}
            </select>
            <select
              aria-label={`Format of ${c.column}`}
              value={c.formatStyle}
              onChange={(e) => onChange({ formatStyle: e.target.value as ColumnDraft['formatStyle'] })}
              className={`${selectClass} !w-auto`}
            >
              <option value="currency">INR currency</option>
              <option value="number">Number</option>
              <option value="percent">Percent</option>
            </select>
            <label className="flex min-h-6 items-center gap-1.5 text-small">
              <input type="checkbox" className={checkClass} checked={c.compact} onChange={(e) => onChange({ compact: e.target.checked })} />
              Compact (K, L, Cr)
            </label>
          </div>
        ) : null}
      </td>
    </tr>
  );
}

function PreviewPanel({ dataset, workspaceId }: { dataset: Dataset; workspaceId: string }): ReactNode {
  const theme = useChartTheme();
  const [tenant, setTenant] = useState<PreviewTenant | null>(null);
  const [nonce, setNonce] = useState(0);
  const ids = useMemo(() => [dataset.id], [dataset.id]);
  const onTenant = useCallback((t: PreviewTenant | null) => setTenant(t), []);

  const dims = dataset.dimensions.slice(0, 3);
  const measures = dataset.measures.slice(0, 3);
  const runnable = dims.length + measures.length > 0 && tenant !== null;
  const q = useKeyedQuery<QueryResult>(
    runnable ? JSON.stringify([dataset.id, dataset.version, tenant, nonce]) : null,
    (signal) =>
      queryApi.preview(
        {
          workspaceId,
          query: {
            datasetId: dataset.id,
            dimensions: dims.map((d) => ({ field: d.name })),
            measures: measures.map((m) => m.name),
            filters: [],
            sort: [],
            limit: 20,
          },
          previewTenant: tenant,
          cache: nonce > 0 ? 'bypass' : 'default',
        },
        signal,
      ),
  );
  const result = q.data;
  const loading = q.phase === 'loading';
  const error = q.error ? describeError(q.error) : null;

  const spec: ChartSpec = {
    id: '00000000-0000-4000-8000-000000000001',
    dashboardId: '00000000-0000-4000-8000-000000000002',
    datasetId: dataset.id,
    title: 'Preview',
    type: 'table',
    query: {
      datasetId: dataset.id,
      dimensions: dims.map((d) => ({ field: d.name })),
      measures: measures.map((m) => m.name),
      filters: [],
      sort: [],
      limit: 20,
    },
    viz: { stacked: false, horizontal: false, showLegend: true, valueFormat: measures[0]?.format ?? { style: 'number', notation: 'indian', compact: false, decimals: 0 } },
    position: { x: 0, y: 0, w: 12, h: 6 },
  };

  return (
    <div className="mt-10" data-testid="dataset-preview">
      <h2 className="mb-2 text-h3 text-foreground">Preview</h2>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <TenantPicker datasetIds={ids} value={tenant} onChange={onTenant} />
        <Button type="button" variant="outline" onClick={() => setNonce((n) => n + 1)} disabled={!runnable}>
          Refresh
        </Button>
      </div>
      {!runnable ? (
        <EmptyState title="Pick a tenant to preview">Choose a tenant, or tick All tenants.</EmptyState>
      ) : loading && !result ? (
        <LoadingState label="Running preview" />
      ) : (
        <NoesisChart spec={spec} result={result} theme={theme} loading={loading} error={error} height={320} onRetry={() => setNonce((n) => n + 1)} />
      )}
    </div>
  );
}
