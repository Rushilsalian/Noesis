'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NoesisChart } from '@noesis/charts';
import type { ChartPosition, ChartSpec, CreateChartRequest, Dataset, PreviewTenant, QueryResult } from '@noesis/shared';
import { describeError, type ClientError } from './api';
import { buttonVariants } from '@noesis/ui/components/button';
import { Field, checkClass, dangerButton, selectClass, secondaryButton, useChartTheme } from './console-ui';
import {
  CHART_TYPES,
  FILTER_OPS,
  buildChartRequest,
  constraintsFor,
  draftFromChart,
  emptyDraft,
  nextPosition,
  numberFormatFromChoice,
  opsForType,
  previewSpec,
  reconcileForType,
  selectionProblem,
  type ChartDraft,
  type FilterDraft,
} from './dashboard-logic';
import { queryApi } from './resources';
import { TenantPicker } from './tenant-picker';
import { useKeyedQuery } from './use-resource';
import { buttonClass, inputClass } from '../ui';

const PREVIEW_ID = '00000000-0000-4000-8000-0000000000aa';

export interface ChartEditorProps {
  workspaceId: string;
  dashboardId: string;
  datasets: readonly Dataset[];
  /** Existing chart to edit, or null for a new one. */
  chart: ChartSpec | null;
  /** Existing charts, used to place a new one. */
  existing: readonly { position: ChartPosition }[];
  previewTenant: PreviewTenant | null;
  onSave: (body: CreateChartRequest, chartId: string | null) => Promise<ClientError | null>;
  onClose: () => void;
}

export function ChartEditor(p: ChartEditorProps): ReactNode {
  const { chart, datasets } = p;
  const theme = useChartTheme();
  const [draft, setDraft] = useState<ChartDraft>(() =>
    chart ? draftFromChart(chart) : emptyDraft(datasets[0]?.id ?? '', 'bar'),
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<ClientError | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const titleRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<Element | null>(null);
  const onCloseRef = useRef(p.onClose);
  useEffect(() => {
    onCloseRef.current = p.onClose;
  });

  const dataset = datasets.find((d) => d.id === draft.datasetId) ?? null;
  const position = chart?.position ?? nextPosition(draft.type, p.existing);

  // Dialog behaviour: focus in, Escape closes, focus returns to the opener.
  useEffect(() => {
    returnFocus.current = document.activeElement;
    titleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (returnFocus.current instanceof HTMLElement) returnFocus.current.focus();
    };
  }, []);

  const set = (patch: Partial<ChartDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const c = constraintsFor(draft.type);
  const spec = useMemo(
    () => (dataset ? previewSpec(draft, dataset, PREVIEW_ID, p.dashboardId) : null),
    [draft, dataset, p.dashboardId],
  );
  const problem = selectionProblem(draft);

  // The preview has its own tenant picker, driven by the selected dataset, so it works on an empty
  // dashboard (whose page-level picker has no datasets). It starts from the dashboard's tenant and
  // switches to the dataset's first tenant when that tenant does not exist there.
  const [ownTenant, setOwnTenant] = useState<PreviewTenant | null>(null);
  const previewTenant = ownTenant ?? p.previewTenant;
  const pickerDatasetIds = useMemo(() => (dataset ? [dataset.id] : []), [dataset]);

  // Live preview (debounced).
  const [nonce, setNonce] = useState(0);
  const previewKey =
    spec && !problem && previewTenant ? JSON.stringify([spec.type, spec.query, previewTenant, nonce]) : null;
  const preview = useKeyedQuery<QueryResult>(
    previewKey,
    (signal) =>
      queryApi.preview(
        {
          workspaceId: p.workspaceId,
          query: spec?.query,
          previewTenant,
          cache: nonce > 0 ? 'bypass' : 'default',
        },
        signal,
      ),
    400,
  );
  const result = previewKey ? preview.data : null;
  const previewLoading = previewKey !== null && preview.phase === 'loading';
  const previewError = preview.phase === 'error' && preview.error ? describeError(preview.error) : null;

  async function save() {
    setSaveError(null);
    if (!dataset) return setProblems(['Choose a dataset.']);
    const built = buildChartRequest(draft, dataset, position);
    if (!built.ok) return setProblems(built.issues.map((i) => (i.path ? `${i.path}: ${i.message}` : i.message)));
    setProblems([]);
    setSaving(true);
    const err = await p.onSave(built.value, chart?.id ?? null);
    setSaving(false);
    if (err) setSaveError(err);
  }

  function toggleDimension(field: string, on: boolean) {
    setDraft((d) => {
      const dimensions = on
        ? [...d.dimensions, { field, grain: '' as const }]
        : d.dimensions.filter((x) => x.field !== field);
      return { ...d, dimensions };
    });
  }
  function toggleMeasure(name: string, on: boolean) {
    setDraft((d) => ({
      ...d,
      measures: on ? [...d.measures, name] : d.measures.filter((x) => x !== name),
    }));
  }

  const dimLimitReached = draft.dimensions.length >= c.maxDims;
  const measureLimitReached = draft.measures.length >= c.maxMeasures;
  const sortable = [...draft.dimensions.map((d) => d.field), ...draft.measures];
  const showStacked = draft.type === 'bar' || draft.type === 'area' || draft.type === 'line';

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-overlay/40" data-testid="chart-editor-overlay">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="chart-editor-title"
        data-testid="chart-editor"
        className="flex h-full w-full max-w-2xl flex-col overflow-y-auto bg-background p-4 shadow-lg sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 id="chart-editor-title" className="text-h3 text-foreground">
            {chart ? 'Edit chart' : 'Add chart'}
          </h2>
          <button type="button" onClick={p.onClose} className={secondaryButton} data-testid="chart-editor-close">
            Close
          </button>
        </div>

        <form
          className="flex flex-col gap-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Field label="Title">
            {(f) => (
              <input
                id={f.id}
                ref={titleRef}
                data-testid="chart-title"
                value={draft.title}
                onChange={(e) => set({ title: e.target.value })}
                className={inputClass}
              />
            )}
          </Field>

          <fieldset>
            <legend className="mb-1 text-sm font-medium">Chart type</legend>
            <div role="radiogroup" aria-label="Chart type" className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="chart-type-picker">
              {CHART_TYPES.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  role="radio"
                  aria-checked={draft.type === t.type}
                  data-testid={`chart-type-${t.type}`}
                  onClick={() => setDraft((d) => reconcileForType(d, t.type))}
                  className={`min-h-8 rounded-md border px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    draft.type === t.type ? 'border-primary bg-muted font-semibold' : 'border-input'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Needs {c.hint}.</p>
          </fieldset>

          <Field label="Dataset">
            {(f) => (
              <select
                id={f.id}
                data-testid="chart-dataset"
                value={draft.datasetId}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...emptyDraft(e.target.value, d.type),
                    title: d.title,
                    valueFormat: d.valueFormat,
                  }))
                }
                className={selectClass}
              >
                {datasets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
          </Field>

          {dataset ? (
            <>
              <fieldset>
                <legend className="mb-1 text-sm font-medium">
                  Dimensions <span className="font-normal text-muted-foreground">({draft.dimensions.length}/{c.maxDims})</span>
                </legend>
                {c.maxDims === 0 ? (
                  <p className="text-sm text-muted-foreground">This chart type does not use dimensions.</p>
                ) : (
                  <ul className="flex flex-col gap-1" data-testid="dimension-list">
                    {dataset.dimensions.map((dim) => {
                      const sel = draft.dimensions.find((x) => x.field === dim.name);
                      const temporal = dim.type === 'date' || dim.type === 'datetime';
                      return (
                        <li key={dim.name} className="flex flex-wrap items-center gap-3">
                          <label className="flex min-h-6 items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              className={checkClass}
                              data-testid={`dim-${dim.name}`}
                              checked={Boolean(sel)}
                              disabled={!sel && dimLimitReached}
                              onChange={(e) => toggleDimension(dim.name, e.target.checked)}
                            />
                            {dim.label}
                          </label>
                          {sel && temporal ? (
                            <select
                              aria-label={`Group ${dim.label} by`}
                              data-testid={`grain-${dim.name}`}
                              value={sel.grain}
                              onChange={(e) =>
                                set({
                                  dimensions: draft.dimensions.map((x) =>
                                    x.field === dim.name ? { ...x, grain: e.target.value as typeof x.grain } : x,
                                  ),
                                })
                              }
                              className={`${selectClass} !w-auto !py-1 text-sm`}
                            >
                              <option value="">Raw value</option>
                              {(['day', 'week', 'month', 'quarter', 'year'] as const).map((g) => (
                                <option key={g} value={g}>
                                  By {g}
                                </option>
                              ))}
                            </select>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </fieldset>

              <fieldset>
                <legend className="mb-1 text-sm font-medium">
                  Measures <span className="font-normal text-muted-foreground">({draft.measures.length}/{c.maxMeasures})</span>
                </legend>
                <ul className="flex flex-col gap-1" data-testid="measure-list">
                  {dataset.measures.map((m) => {
                    const on = draft.measures.includes(m.name);
                    return (
                      <li key={m.name} className="flex flex-wrap items-center gap-3">
                        <label className="flex min-h-6 items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            className={checkClass}
                            data-testid={`measure-${m.name}`}
                            checked={on}
                            disabled={!on && measureLimitReached}
                            onChange={(e) => toggleMeasure(m.name, e.target.checked)}
                          />
                          {m.label}
                        </label>
                        {on && draft.type === 'combo' ? (
                          <>
                            <select
                              aria-label={`${m.label} drawn as`}
                              value={draft.series[m.name]?.as ?? 'bar'}
                              onChange={(e) =>
                                set({
                                  series: {
                                    ...draft.series,
                                    [m.name]: {
                                      as: e.target.value as 'bar' | 'line',
                                      axis: draft.series[m.name]?.axis ?? 'left',
                                    },
                                  },
                                })
                              }
                              className={`${selectClass} !w-auto !py-1 text-sm`}
                            >
                              <option value="bar">Bars</option>
                              <option value="line">Line</option>
                            </select>
                            <select
                              aria-label={`${m.label} axis`}
                              value={draft.series[m.name]?.axis ?? 'left'}
                              onChange={(e) =>
                                set({
                                  series: {
                                    ...draft.series,
                                    [m.name]: {
                                      as: draft.series[m.name]?.as ?? 'bar',
                                      axis: e.target.value as 'left' | 'right',
                                    },
                                  },
                                })
                              }
                              className={`${selectClass} !w-auto !py-1 text-sm`}
                            >
                              <option value="left">Left axis</option>
                              <option value="right">Right axis</option>
                            </select>
                          </>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </fieldset>

              <FiltersEditor dataset={dataset} filters={draft.filters} onChange={(filters) => set({ filters })} />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Field label="Sort by">
                  {(f) => (
                    <select
                      id={f.id}
                      value={draft.sortField}
                      onChange={(e) => set({ sortField: e.target.value })}
                      className={selectClass}
                    >
                      <option value="">Default</option>
                      {sortable.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label="Direction">
                  {(f) => (
                    <select
                      id={f.id}
                      value={draft.sortDir}
                      onChange={(e) => set({ sortDir: e.target.value as 'asc' | 'desc' })}
                      className={selectClass}
                    >
                      <option value="desc">Descending</option>
                      <option value="asc">Ascending</option>
                    </select>
                  )}
                </Field>
                <Field label="Row limit">
                  {(f) => (
                    <input
                      id={f.id}
                      type="number"
                      min={1}
                      max={5000}
                      value={draft.limit}
                      onChange={(e) => set({ limit: Number(e.target.value) })}
                      className={inputClass}
                    />
                  )}
                </Field>
              </div>

              <fieldset className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <legend className="mb-1 text-sm font-medium">Display</legend>
                {showStacked ? (
                  <label className="flex min-h-6 items-center gap-2 text-sm">
                    <input type="checkbox" className={checkClass} checked={draft.stacked} onChange={(e) => set({ stacked: e.target.checked })} />
                    Stacked
                  </label>
                ) : null}
                {draft.type === 'bar' ? (
                  <label className="flex min-h-6 items-center gap-2 text-sm">
                    <input type="checkbox" className={checkClass} checked={draft.horizontal} onChange={(e) => set({ horizontal: e.target.checked })} />
                    Horizontal
                  </label>
                ) : null}
                <label className="flex min-h-6 items-center gap-2 text-sm">
                  <input type="checkbox" className={checkClass} checked={draft.showLegend} onChange={(e) => set({ showLegend: e.target.checked })} />
                  Legend
                </label>
                <label className="flex min-h-6 items-center gap-2 text-sm">
                  Format
                  <select
                    data-testid="value-format"
                    value={draft.valueFormat.style}
                    onChange={(e) =>
                      set({
                        valueFormat: numberFormatFromChoice(
                          e.target.value as ChartDraft['valueFormat']['style'],
                          draft.valueFormat.notation,
                          draft.valueFormat.compact,
                        ),
                      })
                    }
                    className={`${selectClass} !w-auto !py-1 text-sm`}
                  >
                    <option value="currency">INR currency</option>
                    <option value="number">Number</option>
                    <option value="percent">Percent</option>
                  </select>
                </label>
                <label className="flex min-h-6 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className={checkClass}
                    checked={draft.valueFormat.compact}
                    onChange={(e) =>
                      set({
                        valueFormat: numberFormatFromChoice(
                          draft.valueFormat.style,
                          draft.valueFormat.notation,
                          e.target.checked,
                        ),
                      })
                    }
                  />
                  Compact (K, L, Cr)
                </label>
              </fieldset>
            </>
          ) : (
            <p role="alert" className="text-sm text-danger">
              Create a dataset first.
            </p>
          )}

          <div>
            <div className="mb-1 flex items-center justify-between">
              <h3 className="text-sm font-medium">Live preview</h3>
              <button type="button" onClick={() => setNonce((n) => n + 1)} className={secondaryButton} disabled={Boolean(problem) || !previewTenant}>
                Refresh
              </button>
            </div>
            <div className="mb-2">
              <TenantPicker
                datasetIds={pickerDatasetIds}
                value={previewTenant}
                onChange={setOwnTenant}
                testIdPrefix="preview-"
              />
            </div>
            <div className="rounded-lg border bg-card p-2" data-testid="chart-preview">
              {problem ? (
                <p className="p-4 text-sm text-muted-foreground">{problem}</p>
              ) : !previewTenant ? (
                <p className="p-4 text-sm text-muted-foreground">Pick a preview tenant above to see data.</p>
              ) : spec ? (
                <NoesisChart
                  spec={spec}
                  result={result}
                  theme={theme}
                  loading={previewLoading && !result}
                  error={previewError}
                  height={240}
                  onRetry={() => setNonce((n) => n + 1)}
                />
              ) : null}
            </div>
          </div>

          {problems.length > 0 ? (
            <ul role="alert" data-testid="chart-issues" className="list-disc pl-5 text-sm text-danger">
              {problems.slice(0, 6).map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          ) : null}
          {saveError ? (
            <p role="alert" data-testid="chart-save-error" data-error-code={saveError.code} className="text-sm text-danger">
              {describeError(saveError)}
            </p>
          ) : null}
          <div className="flex items-center gap-3">
            <button type="submit" disabled={saving} data-testid="save-chart" className={buttonClass}>
              {saving ? 'Saving…' : chart ? 'Save chart' : 'Add chart'}
            </button>
            <button type="button" onClick={p.onClose} className={buttonVariants({ variant: 'ghost' })}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function FiltersEditor({
  dataset,
  filters,
  onChange,
}: {
  dataset: Dataset;
  filters: FilterDraft[];
  onChange: (f: FilterDraft[]) => void;
}): ReactNode {
  const dims = dataset.dimensions;
  const update = (i: number, patch: Partial<FilterDraft>) =>
    onChange(filters.map((f, n) => (n === i ? { ...f, ...patch } : f)));
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">Filters</legend>
      <ul className="flex flex-col gap-2" data-testid="chart-filters">
        {filters.map((f, i) => {
          const dim = dims.find((d) => d.name === f.field);
          const ops = dim ? opsForType(dim.type) : [];
          const needsValue = f.op !== 'is_null' && f.op !== 'not_null';
          return (
            <li key={i} className="flex flex-wrap items-center gap-2" data-testid="chart-filter-row">
              <select
                aria-label="Filter field"
                value={f.field}
                onChange={(e) => {
                  const d = dims.find((x) => x.name === e.target.value);
                  update(i, { field: e.target.value, op: d && opsForType(d.type).includes(f.op) ? f.op : 'eq' });
                }}
                className={`${selectClass} !w-auto !py-1 text-sm`}
              >
                <option value="">Field…</option>
                {dims.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter operator"
                value={f.op}
                onChange={(e) => update(i, { op: e.target.value as FilterDraft['op'] })}
                className={`${selectClass} !w-auto !py-1 text-sm`}
              >
                {FILTER_OPS.filter((o) => ops.includes(o.op)).map((o) => (
                  <option key={o.op} value={o.op}>
                    {o.label}
                  </option>
                ))}
              </select>
              {needsValue ? (
                <input
                  aria-label="Filter value"
                  value={f.value}
                  placeholder={f.op === 'in' || f.op === 'not_in' ? 'a, b, c' : 'value'}
                  onChange={(e) => update(i, { value: e.target.value })}
                  className={`${inputClass} !w-40 !py-1 text-sm`}
                />
              ) : null}
              {f.op === 'between' ? (
                <input
                  aria-label="Filter upper bound"
                  value={f.to}
                  placeholder="to"
                  onChange={(e) => update(i, { to: e.target.value })}
                  className={`${inputClass} !w-40 !py-1 text-sm`}
                />
              ) : null}
              <button
                type="button"
                onClick={() => onChange(filters.filter((_, n) => n !== i))}
                className={dangerButton}
                aria-label="Remove filter"
              >
                Remove
              </button>
            </li>
          );
        })}
      </ul>
      {filters.length < 10 ? (
        <button
          type="button"
          data-testid="add-chart-filter"
          onClick={() => onChange([...filters, { field: '', op: 'eq', value: '', to: '' }])}
          className={`${secondaryButton} mt-2`}
        >
          Add filter
        </button>
      ) : null}
    </fieldset>
  );
}
