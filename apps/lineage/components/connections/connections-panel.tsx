'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Loader2, Plug, Plus, Trash2 } from 'lucide-react';
import { z } from 'zod';
import { DatasourceSummary, TestDatasourceResponse, canAcceptWriteAccess } from '@noesis/shared';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Badge } from '@noesis/ui/components/badge';
import { Button } from '@noesis/ui/components/button';
import { inputClass } from '@noesis/ui/components/input';
import { EmptyState, LoadingState } from '@noesis/ui/layout/states';
import { call, describeError } from '../../lib/client/api';
import {
  EMPTY_DATASOURCE_FORM,
  TYPE_LABELS,
  buildCreateDatasourceRequest,
  formatDatasourceSubtitle,
  portForTypeChange,
  readOnlyVerdict,
  type DatasourceFormErrors,
  type DatasourceFormValues,
  type RealDatasourceType,
} from '../../lib/client/datasource-logic';

const DatasourceList = z.object({ datasources: z.array(DatasourceSummary) });
const HOSTED_TYPES = ['postgres', 'mysql', 'mssql', 'snowflake'] as const;

function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string | undefined;
  hint?: string;
  children: (p: { id: string; invalid: true | undefined }) => ReactNode;
}): ReactNode {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      {children({ id, invalid: error ? true : undefined })}
      {error ? (
        <p className="text-small text-danger">{error}</p>
      ) : hint ? (
        <p className="text-small text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

interface Props {
  workspaceId: string;
  slug: string;
  canEdit: boolean;
  /** Admins and owners may accept a login that can write (every query still rolls back). */
  canAcceptWrite: boolean;
  limit: { used: number; limit: number };
}

type Notice = { tone: 'ok' | 'warn' | 'bad'; text: string };

/** Connections: list, add, test and delete datasources. Same API shapes and checks as the console. */
export function ConnectionsPanel({ workspaceId, slug, canEdit, canAcceptWrite, limit }: Props): ReactNode {
  const router = useRouter();
  const base = `/api/v1/workspaces/${workspaceId}/datasources`;
  const [items, setItems] = useState<DatasourceSummary[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [v, setV] = useState<DatasourceFormValues>({ ...EMPTY_DATASOURCE_FORM });
  const [errors, setErrors] = useState<DatasourceFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [limitHit, setLimitHit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notices, setNotices] = useState<Record<string, Notice>>({});
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const r = await call(base, { schema: DatasourceList });
      if (cancelled) return;
      if (r.ok) {
        setItems(r.data.datasources.filter((d) => d.config.type !== 'demo'));
        setLoadError(null);
      } else {
        setLoadError(describeError(r.error));
        setItems([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [base, reloadKey]);

  const set = <K extends keyof DatasourceFormValues>(k: K, val: DatasourceFormValues[K]) =>
    setV((p) => ({ ...p, [k]: val }));

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setFormError(null);
    setLimitHit(false);
    const built = buildCreateDatasourceRequest(workspaceId, v);
    if (!built.ok) {
      setErrors(built.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    const r = await call(base, { method: 'POST', body: built.value, schema: DatasourceSummary, key: 'datasource' });
    setSubmitting(false);
    if (!r.ok) {
      if (r.error.code === 'plan_limit_exceeded') setLimitHit(true);
      setFormError(describeError(r.error));
      return;
    }
    // Never keep the password after it has been sent.
    setV({ ...EMPTY_DATASOURCE_FORM });
    setAdding(false);
    load();
    router.refresh();
  }

  async function test(id: string): Promise<void> {
    setBusy(id);
    setNotices((n) => ({ ...n, [id]: { tone: 'ok', text: 'Testing the connection...' } }));
    const r = await call(`${base}/${id}/test`, { method: 'POST', schema: TestDatasourceResponse });
    setBusy(null);
    if (!r.ok) {
      setNotices((n) => ({ ...n, [id]: { tone: 'bad', text: describeError(r.error) } }));
    } else {
      const verdict = readOnlyVerdict({ ...r.data.readOnly, writeAccessAccepted: r.data.writeAccessAccepted });
      setNotices((n) => ({
        ...n,
        [id]: { tone: r.data.ok ? verdict.tone : 'bad', text: r.data.ok ? verdict.title : verdict.title },
      }));
    }
    load();
  }

  async function remove(id: string): Promise<void> {
    setBusy(id);
    const r = await call(`${base}/${id}`, { method: 'DELETE' });
    setBusy(null);
    setConfirmDelete(null);
    if (!r.ok) setNotices((n) => ({ ...n, [id]: { tone: 'bad', text: describeError(r.error) } }));
    else {
      load();
      router.refresh();
    }
  }

  const isMssql = v.type === 'mssql';
  const isSnowflake = v.type === 'snowflake';
  const hasTls = v.type === 'postgres' || v.type === 'mysql';
  const atLimit = limit.used >= limit.limit;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-small text-muted-foreground">
          {limit.used} of {limit.limit} connections used. Use a read-only database login; credentials are encrypted and
          never shown again.
        </p>
        {canEdit && !adding ? (
          <Button type="button" size="sm" onClick={() => setAdding(true)} disabled={atLimit}>
            <Plus aria-hidden="true" />
            Add connection
          </Button>
        ) : null}
      </div>
      {atLimit && canEdit ? (
        <p role="note" className="text-small text-muted-foreground">
          This plan&apos;s connection limit is reached.{' '}
          <Link className="underline" href={`/w/${slug}/billing`}>
            See plans
          </Link>
          .
        </p>
      ) : null}

      {adding ? (
        <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex flex-col gap-4 rounded-lg border bg-card p-5">
          <h3 className="text-base font-semibold text-foreground">New connection</h3>
          {formError ? (
            <Alert variant="destructive">
              <AlertDescription>
                {formError}{' '}
                {limitHit ? (
                  <Link className="font-medium underline" href={`/w/${slug}/billing`}>
                    Upgrade to add more
                  </Link>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}
          <Field label="Name" error={errors.name}>
            {(p) => (
              <input id={p.id} className={inputClass} value={v.name} aria-invalid={p.invalid} onChange={(e) => set('name', e.target.value)} />
            )}
          </Field>
          <Field label="Type">
            {(p) => (
              <select
                id={p.id}
                className={inputClass}
                value={v.type}
                onChange={(e) => {
                  const to = e.target.value as RealDatasourceType;
                  setV((prev) => ({ ...prev, type: to, port: portForTypeChange(prev.port, prev.type, to) }));
                }}
              >
                {HOSTED_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <div className={isSnowflake ? '' : 'grid grid-cols-1 gap-4 sm:grid-cols-[1fr_8rem]'}>
            <Field
              label={isSnowflake ? 'Account host' : 'Host'}
              error={errors.host}
              hint={isSnowflake ? 'For example org-account.snowflakecomputing.com' : 'Hostname or IP address, without a scheme.'}
            >
              {(p) => (
                <input id={p.id} className={inputClass} autoComplete="off" value={v.host} aria-invalid={p.invalid} onChange={(e) => set('host', e.target.value)} />
              )}
            </Field>
            {!isSnowflake ? (
              <Field label="Port" error={errors.port}>
                {(p) => (
                  <input id={p.id} className={inputClass} inputMode="numeric" value={v.port} aria-invalid={p.invalid} onChange={(e) => set('port', e.target.value)} />
                )}
              </Field>
            ) : null}
          </div>
          <Field label="Database" error={errors.database}>
            {(p) => (
              <input id={p.id} className={inputClass} autoComplete="off" value={v.database} aria-invalid={p.invalid} onChange={(e) => set('database', e.target.value)} />
            )}
          </Field>
          {isSnowflake ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Schema" error={errors.schema}>
                {(p) => <input id={p.id} className={inputClass} value={v.schema} onChange={(e) => set('schema', e.target.value)} />}
              </Field>
              <Field label="Warehouse" error={errors.warehouse}>
                {(p) => <input id={p.id} className={inputClass} value={v.warehouse} onChange={(e) => set('warehouse', e.target.value)} />}
              </Field>
              <Field label="Role (optional)" error={errors.role}>
                {(p) => <input id={p.id} className={inputClass} value={v.role} onChange={(e) => set('role', e.target.value)} />}
              </Field>
            </div>
          ) : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="User" error={errors.user}>
              {(p) => (
                <input id={p.id} className={inputClass} autoComplete="off" value={v.user} aria-invalid={p.invalid} onChange={(e) => set('user', e.target.value)} />
              )}
            </Field>
            <Field label={isSnowflake ? 'Programmatic access token' : 'Password'} error={errors.password}>
              {(p) => (
                <input
                  id={p.id}
                  className={inputClass}
                  type="password"
                  autoComplete="new-password"
                  value={v.password}
                  aria-invalid={p.invalid}
                  onChange={(e) => set('password', e.target.value)}
                />
              )}
            </Field>
          </div>
          {hasTls ? (
            <Field label="TLS mode">
              {(p) => (
                <select id={p.id} className={inputClass} value={v.sslMode} onChange={(e) => set('sslMode', e.target.value as DatasourceFormValues['sslMode'])}>
                  <option value="require">Require TLS</option>
                  <option value="verify-full">Verify certificate and host name</option>
                </select>
              )}
            </Field>
          ) : null}
          {isMssql ? (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={v.trustServerCertificate} onChange={(e) => set('trustServerCertificate', e.target.checked)} />
              Trust the server certificate (local development only)
            </label>
          ) : null}
          {canAcceptWriteAccess(v.type) && canAcceptWrite ? (
            <label className="flex flex-col gap-1 rounded-lg border border-warning/50 p-3 text-sm">
              <span className="flex items-center gap-2">
                <input type="checkbox" checked={v.acceptWriteAccess} onChange={(e) => set('acceptWriteAccess', e.target.checked)} />
                Accept a login with write permissions (admins only)
              </span>
              <span className="text-small text-muted-foreground">
                Noesis runs every query in a transaction that is rolled back, so it never changes your data. A read-only
                login is still safer.
              </span>
            </label>
          ) : null}
          <div className="flex items-center gap-2">
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              Create connection
            </Button>
            <Button type="button" variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {loadError ? (
        <p role="alert" className="text-small text-danger">
          {loadError}
        </p>
      ) : null}
      {items === null ? (
        <LoadingState label="Loading connections" rows={2} />
      ) : items.length === 0 ? (
        <EmptyState icon={Plug} title="No connections yet">
          Add a read-only login to your database, test it, then run a hosted scan.
        </EmptyState>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {items.map((d) => {
            const n = notices[d.id];
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-foreground">{d.name}</p>
                  <p className="truncate text-small text-muted-foreground">{formatDatasourceSubtitle(d.config)}</p>
                  {d.status === 'error' && d.lastErrorCode ? (
                    <p className="text-small text-danger">Last test failed: {d.lastErrorCode.replaceAll('_', ' ')}</p>
                  ) : null}
                  {n ? (
                    <p role="status" className={n.tone === 'bad' ? 'text-small text-danger' : 'text-small text-foreground'}>
                      {n.text}
                    </p>
                  ) : null}
                </div>
                <Badge variant={d.status === 'active' ? 'default' : d.status === 'error' ? 'destructive' : 'secondary'}>
                  {d.status === 'pending' ? 'not tested' : d.status}
                </Badge>
                {d.writeAccessAccepted ? <Badge variant="outline">write login accepted</Badge> : null}
                {canEdit ? (
                  <span className="inline-flex gap-1">
                    <Button type="button" size="sm" variant="outline" disabled={busy === d.id} onClick={() => void test(d.id)}>
                      {busy === d.id ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                      Test
                    </Button>
                    {confirmDelete === d.id ? (
                      <>
                        <Button type="button" size="sm" variant="destructive" disabled={busy === d.id} onClick={() => void remove(d.id)}>
                          Delete connection
                        </Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDelete(null)}>
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <Button type="button" size="sm" variant="ghost" aria-label={`Delete ${d.name}`} onClick={() => setConfirmDelete(d.id)}>
                        <Trash2 aria-hidden="true" />
                      </Button>
                    )}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
