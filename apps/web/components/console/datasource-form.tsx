'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { describeError } from './api';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Button, buttonVariants } from '@noesis/ui/components/button';
import { canAcceptWriteAccess } from '@noesis/shared';
import { Field, PageHeader, Crumbs, checkClass, selectClass } from './console-ui';
import {
  EMPTY_DATASOURCE_FORM,
  buildCreateDatasourceRequest,
  buildDemoDatasourceRequest,
  portForTypeChange,
  TYPE_LABELS,
  type DatasourceFormErrors,
  type DatasourceFormValues,
  type RealDatasourceType,
} from './datasource-logic';
import { datasourcesApi } from './resources';
import { inputClass } from '../ui';

export function DatasourceForm({ slug, workspaceId }: { slug: string; workspaceId: string }): ReactNode {
  const router = useRouter();
  const [v, setV] = useState<DatasourceFormValues>(EMPTY_DATASOURCE_FORM);
  const [errors, setErrors] = useState<DatasourceFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof DatasourceFormValues>(k: K, val: DatasourceFormValues[K]) =>
    setV((p) => ({ ...p, [k]: val }));

  async function afterCreate(id: string) {
    router.push(`/app/${slug}/datasources/${id}`);
    router.refresh();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const built = buildCreateDatasourceRequest(workspaceId, v);
    if (!built.ok) {
      setErrors(built.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    const r = await datasourcesApi.create(built.value);
    setSubmitting(false);
    if (!r.ok) {
      setFormError(describeError(r.error));
      return;
    }
    // Never keep the password around after it has been sent.
    set('password', '');
    await afterCreate(r.data.id);
  }

  async function addDemo() {
    setSubmitting(true);
    setFormError(null);
    const r = await datasourcesApi.create(buildDemoDatasourceRequest(workspaceId));
    setSubmitting(false);
    if (!r.ok) setFormError(describeError(r.error));
    else await afterCreate(r.data.id);
  }

  const isMssql = v.type === 'mssql';
  const isBigQuery = v.type === 'bigquery';
  const isSnowflake = v.type === 'snowflake';
  const hasTls = v.type === 'postgres' || v.type === 'mysql' || v.type === 'clickhouse';

  return (
    <section className="mx-auto w-full max-w-xl" data-testid="datasource-form-page">
      <PageHeader
        breadcrumb={<Crumbs items={[{ label: 'Datasources', href: `/app/${slug}/datasources` }, { label: 'New datasource' }]} />}
        title="New datasource"
        description="Use a database user with read-only permissions. Noesis checks this and refuses writable users unless an admin accepts write access."
      />
      <div className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4">
        <div className="min-w-0 flex-1">
          <p className="font-medium">Just exploring?</p>
          <p className="text-sm text-muted-foreground">Use the built-in demo orders and customers data.</p>
        </div>
        <Button type="button" variant="outline" data-testid="form-add-demo" onClick={() => void addDemo()} disabled={submitting}>
          Add demo data
        </Button>
      </div>
      <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4" noValidate data-testid="datasource-form">
        {formError ? (
          <Alert variant="destructive" data-testid="form-error">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        ) : null}
        <Field label="Name" error={errors.name}>
          {(p) => (
            <input
              id={p.id}
              name="name"
              value={v.name}
              onChange={(e) => set('name', e.target.value)}
              aria-invalid={p.invalid}
              aria-describedby={p.describedBy}
              className={inputClass}
            />
          )}
        </Field>
        <Field label="Type">
          {(p) => (
            <select
              id={p.id}
              name="type"
              value={v.type}
              onChange={(e) => {
                const to = e.target.value as RealDatasourceType;
                setV((prev) => ({ ...prev, type: to, port: portForTypeChange(prev.port, prev.type, to) }));
              }}
              className={selectClass}
            >
              {(['postgres', 'mysql', 'mssql', 'bigquery', 'snowflake', 'clickhouse'] as const).map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          )}
        </Field>
        {isBigQuery ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="GCP Project ID" error={errors.projectId}>
                {(p) => (
                  <input
                    id={p.id}
                    name="projectId"
                    autoComplete="off"
                    value={v.projectId}
                    onChange={(e) => set('projectId', e.target.value)}
                    aria-invalid={p.invalid}
                    aria-describedby={p.describedBy}
                    className={inputClass}
                  />
                )}
              </Field>
              <Field label="BigQuery Dataset" error={errors.dataset}>
                {(p) => (
                  <input
                    id={p.id}
                    name="dataset"
                    autoComplete="off"
                    value={v.dataset}
                    onChange={(e) => set('dataset', e.target.value)}
                    aria-invalid={p.invalid}
                    aria-describedby={p.describedBy}
                    className={inputClass}
                  />
                )}
              </Field>
            </div>
            <Field label="Location (optional)" error={errors.location}>
              {(p) => (
                <input
                  id={p.id}
                  name="location"
                  value={v.location}
                  onChange={(e) => set('location', e.target.value)}
                  className={inputClass}
                />
              )}
            </Field>
            <Field label="Service Account JSON" error={errors.password} hint="Stored encrypted. Grant BigQuery Data Viewer + Job User only.">
              {(p) => (
                <textarea
                  id={p.id}
                  name="password"
                  rows={4}
                  value={v.password}
                  onChange={(e) => set('password', e.target.value)}
                  aria-invalid={p.invalid}
                  aria-describedby={p.describedBy}
                  className={`${inputClass} h-auto py-2 font-mono text-xs`}
                />
              )}
            </Field>
          </>
        ) : (
          <>
            <div className={isSnowflake ? '' : 'grid grid-cols-1 gap-4 sm:grid-cols-[1fr_8rem]'}>
              <Field
                label={isSnowflake ? 'Account Host' : 'Host'}
                error={errors.host}
                hint={
                  isSnowflake
                    ? 'e.g. org-account.snowflakecomputing.com'
                    : 'Hostname or IP address, without a scheme.'
                }
              >
                {(p) => (
                  <input
                    id={p.id}
                    name="host"
                    autoComplete="off"
                    value={v.host}
                    onChange={(e) => set('host', e.target.value)}
                    aria-invalid={p.invalid}
                    aria-describedby={p.describedBy}
                    className={inputClass}
                  />
                )}
              </Field>
              {!isSnowflake ? (
                <Field label="Port" error={errors.port}>
                  {(p) => (
                    <input
                      id={p.id}
                      name="port"
                      inputMode="numeric"
                      value={v.port}
                      onChange={(e) => set('port', e.target.value)}
                      aria-invalid={p.invalid}
                      aria-describedby={p.describedBy}
                      className={inputClass}
                    />
                  )}
                </Field>
              ) : null}
            </div>
            <Field label="Database" error={errors.database}>
              {(p) => (
                <input
                  id={p.id}
                  name="database"
                  autoComplete="off"
                  value={v.database}
                  onChange={(e) => set('database', e.target.value)}
                  aria-invalid={p.invalid}
                  aria-describedby={p.describedBy}
                  className={inputClass}
                />
              )}
            </Field>
            {isSnowflake ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Field label="Schema" error={errors.schema}>
                  {(p) => (
                    <input id={p.id} value={v.schema} onChange={(e) => set('schema', e.target.value)} className={inputClass} />
                  )}
                </Field>
                <Field label="Warehouse" error={errors.warehouse}>
                  {(p) => (
                    <input id={p.id} value={v.warehouse} onChange={(e) => set('warehouse', e.target.value)} className={inputClass} />
                  )}
                </Field>
                <Field label="Role (optional)" error={errors.role}>
                  {(p) => (
                    <input id={p.id} value={v.role} onChange={(e) => set('role', e.target.value)} className={inputClass} />
                  )}
                </Field>
              </div>
            ) : null}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="User" error={errors.user}>
                {(p) => (
                  <input
                    id={p.id}
                    name="user"
                    autoComplete="off"
                    value={v.user}
                    onChange={(e) => set('user', e.target.value)}
                    aria-invalid={p.invalid}
                    aria-describedby={p.describedBy}
                    className={inputClass}
                  />
                )}
              </Field>
              <Field
                label={isSnowflake ? 'Programmatic Access Token' : 'Password'}
                error={errors.password}
                hint="Stored encrypted. It is never shown again."
              >
                {(p) => (
                  <input
                    id={p.id}
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    value={v.password}
                    onChange={(e) => set('password', e.target.value)}
                    aria-invalid={p.invalid}
                    aria-describedby={p.describedBy}
                    className={inputClass}
                  />
                )}
              </Field>
            </div>
          </>
        )}
        {canAcceptWriteAccess(v.type) ? (
          <div className="flex flex-col gap-1 rounded-lg border border-warning/50 p-3" data-testid="accept-write-access">
            <label className="flex min-h-6 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className={checkClass}
                checked={v.acceptWriteAccess}
                onChange={(e) => set('acceptWriteAccess', e.target.checked)}
              />
              Accept a login with write permissions (admins only)
            </label>
            <p className="text-sm text-muted-foreground">
              Noesis runs every query in a transaction that is rolled back, so it never changes your data. The stored
              password still grants write access, so a read-only login is safer.
            </p>
          </div>
        ) : null}
        {isMssql ? (
          <label className="flex min-h-6 items-center gap-2 text-sm">
            <input
              type="checkbox"
              className={checkClass}
              checked={v.trustServerCertificate}
              onChange={(e) => set('trustServerCertificate', e.target.checked)}
            />
            Trust the server certificate (local development only)
          </label>
        ) : hasTls ? (
          <>
            <Field label="TLS mode">
              {(p) => (
                <select
                  id={p.id}
                  value={v.sslMode}
                  onChange={(e) => set('sslMode', e.target.value as DatasourceFormValues['sslMode'])}
                  className={selectClass}
                >
                  <option value="require">Require TLS (certificates are verified in production)</option>
                  <option value="verify-full">Verify certificate and host name</option>
                </select>
              )}
            </Field>
            <Field label="CA certificate (PEM; paste your private CA here)" error={errors.caPem}>
              {(p) => (
                <textarea
                  id={p.id}
                  rows={3}
                  value={v.caPem}
                  onChange={(e) => set('caPem', e.target.value)}
                  aria-describedby={p.describedBy}
                  className={`${inputClass} h-auto py-2 font-mono text-xs`}
                />
              )}
            </Field>
          </>
        ) : null}
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={submitting} data-testid="create-datasource">
            {submitting ? 'Creating…' : 'Create datasource'}
          </Button>
          <Link href={`/app/${slug}/datasources`} className={buttonVariants({ variant: 'ghost' })}>
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}
