'use client';

import { useState, type ReactNode } from 'react';
import type { DashboardFilter, Dataset } from '@noesis/shared';
import { Field, selectClass, secondaryButton } from './console-ui';
import { filterIdFor } from './dashboard-logic';
import { inputClass } from '../ui';

export type RawFilterValue = string | { from: string; to: string };
export type RawFilterValues = Record<string, RawFilterValue>;

/** Controls for dashboard filters. Free text for select types (no distinct-values route in Phase 2). */
export function FilterBar({
  filters,
  values,
  onChange,
}: {
  filters: readonly DashboardFilter[];
  values: RawFilterValues;
  onChange: (v: RawFilterValues) => void;
}): ReactNode {
  if (filters.length === 0) return null;
  const set = (id: string, v: RawFilterValue) => onChange({ ...values, [id]: v });
  return (
    <div className="flex flex-wrap items-end gap-4" role="group" aria-label="Dashboard filters" data-testid="filter-bar">
      {filters.map((f) => {
        const v = values[f.id];
        return f.control === 'date_range' ? (
          <fieldset key={f.id} className="flex items-end gap-2" data-testid={`filter-${f.id}`}>
            <legend className="mb-1 text-sm font-medium">{f.label}</legend>
            <input
              type="date"
              aria-label={`${f.label} from`}
              value={typeof v === 'object' ? v.from : ''}
              onChange={(e) => set(f.id, { from: e.target.value, to: typeof v === 'object' ? v.to : '' })}
              className={`${inputClass} !w-auto`}
            />
            <input
              type="date"
              aria-label={`${f.label} to`}
              value={typeof v === 'object' ? v.to : ''}
              onChange={(e) => set(f.id, { from: typeof v === 'object' ? v.from : '', to: e.target.value })}
              className={`${inputClass} !w-auto`}
            />
          </fieldset>
        ) : (
          <Field
            key={f.id}
            label={f.label}
            hint={f.control === 'multi_select' ? 'Comma separated' : undefined}
          >
            {(p) => (
              <input
                id={p.id}
                data-testid={`filter-${f.id}`}
                aria-describedby={p.describedBy}
                value={typeof v === 'string' ? v : ''}
                onChange={(e) => set(f.id, e.target.value)}
                className={`${inputClass} !w-44`}
              />
            )}
          </Field>
        );
      })}
    </div>
  );
}

const CONTROL_LABELS: Record<DashboardFilter['control'], string> = {
  select: 'Single value',
  multi_select: 'Several values',
  date_range: 'Date range',
};

/** Editor for the dashboard's filter definitions. */
export function FilterEditor({
  filters,
  datasets,
  saving,
  onSave,
  onClose,
}: {
  filters: readonly DashboardFilter[];
  /** Datasets used by the dashboard's charts. */
  datasets: readonly Dataset[];
  saving: boolean;
  onSave: (f: DashboardFilter[]) => void;
  onClose: () => void;
}): ReactNode {
  const [list, setList] = useState<DashboardFilter[]>(() => filters.map((f) => ({ ...f, targets: [...f.targets] })));
  const [label, setLabel] = useState('');
  const [control, setControl] = useState<DashboardFilter['control']>('select');
  const [datasetId, setDatasetId] = useState(datasets[0]?.id ?? '');
  const [field, setField] = useState('');

  const dataset = datasets.find((d) => d.id === datasetId);
  const fieldOptions = (dataset?.dimensions ?? []).filter((d) =>
    control === 'date_range' ? d.type === 'date' || d.type === 'datetime' : d.type !== 'date' && d.type !== 'datetime',
  );
  const effectiveField = fieldOptions.some((d) => d.name === field) ? field : (fieldOptions[0]?.name ?? '');
  const canAdd = label.trim() !== '' && datasetId !== '' && effectiveField !== '' && list.length < 8;

  function add() {
    const id = filterIdFor(label, list.map((f) => f.id));
    setList([
      ...list,
      { id, label: label.trim(), control, targets: [{ datasetId, field: effectiveField }] },
    ]);
    setLabel('');
  }

  return (
    <div className="rounded-md border border-border p-4" data-testid="filter-editor">
      <h2 className="mb-3 text-lg font-semibold">Dashboard filters</h2>
      {list.length === 0 ? <p className="mb-3 text-sm text-muted-foreground">No filters yet.</p> : null}
      <ul className="mb-4 flex flex-col gap-2" data-testid="filter-list">
        {list.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>
              <strong>{f.label}</strong> · {CONTROL_LABELS[f.control]} ·{' '}
              {f.targets.map((t) => `${datasets.find((d) => d.id === t.datasetId)?.name ?? 'dataset'}.${t.field}`).join(', ')}
            </span>
            <button
              type="button"
              onClick={() => setList(list.filter((x) => x.id !== f.id))}
              className="text-danger underline"
              aria-label={`Remove filter ${f.label}`}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      {datasets.length === 0 ? (
        <p className="text-sm text-muted-foreground">Add a chart first; filters target the datasets your charts use.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Field label="Label">
            {(p) => (
              <input
                id={p.id}
                data-testid="new-filter-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className={inputClass}
              />
            )}
          </Field>
          <Field label="Control">
            {(p) => (
              <select
                id={p.id}
                data-testid="new-filter-control"
                value={control}
                onChange={(e) => setControl(e.target.value as DashboardFilter['control'])}
                className={selectClass}
              >
                {(Object.keys(CONTROL_LABELS) as DashboardFilter['control'][]).map((c) => (
                  <option key={c} value={c}>
                    {CONTROL_LABELS[c]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Dataset">
            {(p) => (
              <select
                id={p.id}
                value={datasetId}
                onChange={(e) => setDatasetId(e.target.value)}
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
          <Field label="Dimension" hint={fieldOptions.length === 0 ? 'No suitable dimension' : undefined}>
            {(p) => (
              <select
                id={p.id}
                data-testid="new-filter-field"
                value={effectiveField}
                onChange={(e) => setField(e.target.value)}
                className={selectClass}
              >
                {fieldOptions.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={add} disabled={!canAdd} data-testid="add-filter" className={secondaryButton}>
          Add filter
        </button>
        <button
          type="button"
          onClick={() => onSave(list)}
          disabled={saving}
          data-testid="save-filters"
          className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save filters'}
        </button>
        <button type="button" onClick={onClose} className="text-sm text-muted-foreground underline">
          Cancel
        </button>
      </div>
    </div>
  );
}
