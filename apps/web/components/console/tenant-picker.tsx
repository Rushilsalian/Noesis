'use client';

import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import type { PreviewTenant } from '@noesis/shared';
import { describeError, type ApiResult } from './api';
import { checkClass, secondaryButton, selectClass } from './console-ui';
import { datasetsApi } from './resources';
import { reconcileTenant } from './tenant-logic';
import { useKeyedQuery } from './use-resource';

/** Console-only: which tenant the preview runs as. Never sent by the embed path. */
export function tenantKey(t: PreviewTenant | null): string {
  if (t === null) return 'none';
  return t.mode === 'all' ? 'all' : `v:${typeof t.value}:${String(t.value)}`;
}

interface TenantList {
  values: (string | number)[];
  /** Viewers cannot list tenants (editor-only route); they type a value instead. */
  manual: boolean;
  error: string | null;
}

async function loadTenants(ids: string[]): Promise<ApiResult<TenantList>> {
  const results = await Promise.all(ids.map((d) => datasetsApi.tenants(d)));
  const merged = new Map<string, string | number>();
  let anyOk = false;
  let allForbidden = true;
  let firstError: string | null = null;
  for (const r of results) {
    if (r.ok) {
      anyOk = true;
      for (const v of r.data) merged.set(`${typeof v}:${String(v)}`, v);
    } else {
      if (r.error.code !== 'forbidden') allForbidden = false;
      firstError ??= describeError(r.error);
    }
  }
  const failed = !anyOk && firstError !== null;
  return {
    ok: true,
    status: 200,
    data: {
      values: [...merged.values()].slice(0, 100),
      manual: failed && allForbidden,
      error: failed && !allForbidden ? firstError : null,
    },
  };
}

export function TenantPicker({
  datasetIds,
  value,
  onChange,
  testIdPrefix = '',
}: {
  datasetIds: readonly string[];
  value: PreviewTenant | null;
  onChange: (t: PreviewTenant | null) => void;
  /** Prefixes every data-testid so a second picker (chart editor) does not collide with the page's. */
  testIdPrefix?: string;
}): ReactNode {
  const id = useId();
  const [typed, setTyped] = useState('');
  const idsKey = datasetIds.join(',');
  const q = useKeyedQuery<TenantList>(`tenants:${idsKey}`, () =>
    idsKey === '' ? Promise.resolve({ ok: true, status: 200, data: { values: [], manual: false, error: null } }) : loadTenants(idsKey.split(',')),
  );
  const list = q.phase === 'ready' ? q.data : null;
  const options = useMemo(() => list?.values ?? [], [list]);

  const manual = list?.manual ?? false;

  // Default to the first tenant once known (explicit choice, never an implicit "all"). A remembered
  // tenant that this dataset set does not have is replaced too.
  useEffect(() => {
    if (list === null) return;
    const next = reconcileTenant(value, options, manual);
    if (next !== undefined) onChange(next);
  }, [list, options, manual, value, onChange]);

  const all = value?.mode === 'all';
  const selected = value?.mode === 'value' ? `${typeof value.value}:${String(value.value)}` : '';

  return (
    <div className="flex flex-wrap items-center gap-3" data-testid={`${testIdPrefix}tenant-picker`}>
      <label htmlFor={`${id}-tenant`} className="text-sm font-medium">
        Preview as tenant
      </label>
      {manual ? (
        <>
          <input
            id={`${id}-tenant`}
            data-testid={`${testIdPrefix}tenant-input`}
            value={typed}
            disabled={all}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && typed.trim() !== '') onChange({ mode: 'value', value: typed.trim() });
            }}
            className={`${selectClass} !w-auto min-w-40`}
          />
          <button
            type="button"
            disabled={all || typed.trim() === ''}
            onClick={() => onChange({ mode: 'value', value: typed.trim() })}
            className={secondaryButton}
          >
            Apply
          </button>
        </>
      ) : (
        <select
          id={`${id}-tenant`}
          data-testid={`${testIdPrefix}tenant-select`}
          disabled={all || list === null || options.length === 0}
          value={all ? '' : selected}
          onChange={(e) => {
            const hit = options.find((o) => `${typeof o}:${String(o)}` === e.target.value);
            if (hit !== undefined) onChange({ mode: 'value', value: hit });
          }}
          className={`${selectClass} !w-auto min-w-40`}
        >
          {all ? <option value="">All tenants</option> : null}
          {list === null ? <option value="">Loading…</option> : null}
          {list !== null && options.length === 0 && !all ? <option value="">No tenants found</option> : null}
          {options.map((o) => (
            <option key={`${typeof o}:${String(o)}`} value={`${typeof o}:${String(o)}`}>
              {String(o)}
            </option>
          ))}
        </select>
      )}
      <label className="flex min-h-6 items-center gap-2 text-sm">
        <input
          type="checkbox"
          className={checkClass}
          data-testid={`${testIdPrefix}all-tenants-toggle`}
          checked={all}
          onChange={(e) => {
            if (e.target.checked) onChange({ mode: 'all' });
            else {
              const first = options[0];
              onChange(first !== undefined ? { mode: 'value', value: first } : null);
            }
          }}
        />
        All tenants
      </label>
      {all ? (
        <span role="status" className="text-small text-muted-foreground" data-testid={`${testIdPrefix}all-tenants-warning`}>
          Console preview only. Embedded dashboards always show a single tenant.
        </span>
      ) : null}
      {list?.error ? (
        <span role="alert" className="text-small text-danger">
          {list.error}
        </span>
      ) : null}
    </div>
  );
}
