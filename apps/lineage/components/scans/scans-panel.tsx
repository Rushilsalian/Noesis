'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Loader2, Play, Trash2, Upload } from 'lucide-react';
import { z } from 'zod';
import { DatasourceSummary, ImportScanResponse, ScanSummary } from '@noesis/shared';
import { parseGraphFile } from '@noesis/lineage-viewer';
import { Alert, AlertDescription, AlertTitle } from '@noesis/ui/components/alert';
import { Badge } from '@noesis/ui/components/badge';
import { Button, buttonVariants } from '@noesis/ui/components/button';
import { inputClass } from '@noesis/ui/components/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@noesis/ui/components/table';
import { EmptyState } from '@noesis/ui/layout/states';
import { call, describeError } from '../../lib/client/api';
import { driveScan, scanErrorText, type ScanFailure, type ScanStep } from '../../lib/client/scan-driver';
import { ConsentDialog, hasAcceptedNotice, rememberNotice } from './consent-dialog';

const DatasourceList = z.object({ datasources: z.array(DatasourceSummary) });
const HOSTED_TYPES = new Set(['postgres', 'mysql', 'mssql', 'snowflake']);
const dateFmt = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });

const STEP_TEXT: Record<ScanStep, string> = {
  creating: 'Starting the scan',
  reading: 'Reading the database catalog (up to a minute)',
  parsing: 'Parsing views, procedures, functions and triggers (up to a minute)',
  done: 'Done',
};

interface Props {
  workspaceId: string;
  slug: string;
  canEdit: boolean;
  scans: ScanSummary[];
  /** Plan feature: compare of stored scans. */
  storedCompare: boolean;
  usage: { hostedUsed: number; hostedLimit: number; storedUsed: number; storedLimit: number };
}

function statusVariant(status: ScanSummary['status']): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'ready') return 'default';
  if (status === 'failed') return 'destructive';
  return 'secondary';
}

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Stored scans: run a hosted scan, import a CLI file, open, compare and delete. The server decides every limit. */
export function ScansPanel({ workspaceId, slug, canEdit, scans, storedCompare, usage }: Props): ReactNode {
  const router = useRouter();
  const [datasources, setDatasources] = useState<DatasourceSummary[] | null>(null);
  const [datasourceId, setDatasourceId] = useState('');
  const [label, setLabel] = useState('');
  const [schemaText, setSchemaText] = useState('');
  const [step, setStep] = useState<ScanStep | null>(null);
  const [failure, setFailure] = useState<ScanFailure | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const running = step !== null && step !== 'done';

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const r = await call(`/api/v1/workspaces/${workspaceId}/datasources`, { schema: DatasourceList });
      if (cancelled) return;
      const usable = r.ok ? r.data.datasources.filter((d) => d.status === 'active' && HOSTED_TYPES.has(d.config.type)) : [];
      setDatasources(usable);
      setDatasourceId((cur) => cur || usable[0]?.id || '');
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  // Poll while a scan row is still active (for example after a page reload mid-scan).
  const hasActive = scans.some((s) => s.status === 'queued' || s.status === 'reading' || s.status === 'parsing');
  useEffect(() => {
    if (!hasActive || running) return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [hasActive, running, router]);

  async function start(resume?: { scanId: string; from: 'catalog' | 'parse' }): Promise<void> {
    setFailure(null);
    const schemas = schemaText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const trimmed = label.trim() || `Scan ${dateFmt.format(new Date())}`;
    const outcome = await driveScan(
      { workspaceId, datasourceId, label: trimmed, schemas },
      (s) => setStep(s),
      resume ? { resume } : {},
    );
    if (outcome.ok) {
      setStep(null);
      setLabel('');
      router.refresh();
      router.push(`/w/${slug}/scans/${outcome.scan.id}`);
      return;
    }
    setStep(null);
    setFailure(outcome.failure);
    router.refresh();
  }

  function onSubmit(e: FormEvent): void {
    e.preventDefault();
    if (!datasourceId || running) return;
    if (!hasAcceptedNotice(window.localStorage)) {
      setConsentOpen(true);
      return;
    }
    void start();
  }

  async function onImport(e: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    setImportError(null);
    try {
      const bytes = await file.arrayBuffer();
      const parsed = await parseGraphFile(new Blob([bytes]));
      if (!parsed.ok) {
        setImportError('This is not a valid lineage.json.');
        return;
      }
      const created = await call(`/api/v1/lineage/scans/import`, {
        method: 'POST',
        body: {
          workspaceId,
          label: file.name.replace(/\.json$/i, '').slice(0, 120) || 'Imported scan',
          sizeBytes: bytes.byteLength,
          sha256: await sha256Hex(bytes),
          schemaVersion: 1,
          objectCount: parsed.graph.nodes.length,
        },
        schema: ImportScanResponse,
      });
      if (!created.ok) {
        setImportError(describeError(created.error));
        return;
      }
      const put = await fetch(created.data.uploadUrl, {
        method: 'PUT',
        headers: { 'content-type': 'application/json', 'x-upsert': 'true' },
        body: bytes,
      });
      if (!put.ok) {
        setImportError('The upload failed. Try again.');
        return;
      }
      const done = await call(`/api/v1/lineage/scans/${created.data.scan.id}/complete`, {
        method: 'POST',
        schema: ScanSummary,
      });
      if (!done.ok) {
        setImportError(describeError(done.error));
        return;
      }
      router.refresh();
    } catch {
      setImportError('Could not import this file.');
    } finally {
      setImporting(false);
    }
  }

  async function remove(id: string): Promise<void> {
    setListError(null);
    const r = await call(`/api/v1/lineage/scans/${id}`, { method: 'DELETE' });
    setConfirmDelete(null);
    if (!r.ok) setListError(describeError(r.error));
    else router.refresh();
  }

  const noDatasource = datasources !== null && datasources.length === 0;

  return (
    <div className="space-y-8">
      <section aria-labelledby="run-scan" className="space-y-4 rounded-lg border bg-card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="run-scan" className="text-base font-semibold text-foreground">
            Run a hosted scan
          </h3>
          <p className="text-small text-muted-foreground">
            {usage.hostedUsed} of {usage.hostedLimit} hosted scans used this month
          </p>
        </div>
        {!canEdit ? (
          <p className="text-small text-muted-foreground">Only editors, admins and owners can run scans.</p>
        ) : noDatasource ? (
          <p className="text-small text-muted-foreground">
            No usable connection yet.{' '}
            <Link className="underline" href={`/w/${slug}/connections`}>
              Add and test a connection
            </Link>{' '}
            (PostgreSQL, MySQL, SQL Server or Snowflake).
          </p>
        ) : (
          <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
              Connection
              <select
                className={inputClass}
                value={datasourceId}
                onChange={(e) => setDatasourceId(e.target.value)}
                disabled={running || datasources === null}
              >
                {(datasources ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
              Label
              <input
                className={inputClass}
                value={label}
                maxLength={120}
                placeholder="Nightly, before migration..."
                onChange={(e) => setLabel(e.target.value)}
                disabled={running}
              />
            </label>
            <Button type="submit" disabled={running || !datasourceId}>
              {running ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Play aria-hidden="true" />}
              Run scan
            </Button>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground sm:col-span-3">
              Schemas (optional, comma separated)
              <input
                className={inputClass}
                value={schemaText}
                placeholder="All schemas"
                onChange={(e) => setSchemaText(e.target.value)}
                disabled={running}
              />
            </label>
          </form>
        )}

        {running && step ? (
          <p role="status" className="flex items-center gap-2 text-small text-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            {STEP_TEXT[step]}. Keep this tab open.
          </p>
        ) : null}

        {failure ? (
          <Alert variant="destructive" role="alert">
            <AlertTitle>
              {failure.code === 'plan_limit_exceeded' ? 'Plan limit reached' : 'The scan did not finish'}
            </AlertTitle>
            <AlertDescription className="space-y-2">
              <p>{failure.message}</p>
              {failure.planLimit ? (
                <p>
                  You have used {failure.planLimit.used} of {failure.planLimit.limit} on the{' '}
                  {failure.planLimit.plan.replace('lineage_', '')} plan.{' '}
                  <Link className="font-medium underline" href={`/w/${slug}/billing`}>
                    Upgrade to continue
                  </Link>
                  .
                </p>
              ) : null}
              {failure.code === 'catalog_too_large' ? (
                <p>The free CLI has no size limit and keeps everything on your machine.</p>
              ) : null}
              {failure.resumeFrom && failure.scanId ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void start({ scanId: failure.scanId as string, from: failure.resumeFrom as 'catalog' | 'parse' })}
                >
                  Retry
                </Button>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}
      </section>

      <ConsentDialog
        open={consentOpen}
        onCancel={() => setConsentOpen(false)}
        onAccept={() => {
          rememberNotice(window.localStorage);
          setConsentOpen(false);
          void start();
        }}
      />

      <section aria-labelledby="stored-scans" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="stored-scans" className="text-base font-semibold text-foreground">
            Stored scans{' '}
            <span className="text-small font-normal text-muted-foreground">
              ({usage.storedUsed} of {usage.storedLimit})
            </span>
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            {picked.length === 2 && storedCompare ? (
              <Link className={buttonVariants({ size: 'sm' })} href={`/w/${slug}/compare?a=${picked[0]}&b=${picked[1]}`}>
                Compare selected
              </Link>
            ) : null}
            {canEdit ? (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  onChange={(e) => void onImport(e)}
                  aria-label="Import a lineage.json file"
                />
                <Button type="button" variant="outline" size="sm" disabled={importing} onClick={() => fileRef.current?.click()}>
                  {importing ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Upload aria-hidden="true" />}
                  Import a CLI file
                </Button>
              </>
            ) : null}
          </div>
        </div>
        {importError ? (
          <p role="alert" className="text-small text-danger">
            {importError}
          </p>
        ) : null}
        {listError ? (
          <p role="alert" className="text-small text-danger">
            {listError}
          </p>
        ) : null}
        {!storedCompare ? (
          <p className="text-caption text-muted-foreground">
            Comparing stored scans is part of the paid plans.{' '}
            <Link className="underline" href={`/w/${slug}/billing`}>
              See plans
            </Link>
            . Comparing two local files is always free and private, on the{' '}
            <Link className="underline" href="/compare">
              Compare page
            </Link>
            .
          </p>
        ) : null}

        {scans.length === 0 ? (
          <EmptyState title="No stored scans yet">Run a hosted scan or import a lineage.json made with the CLI.</EmptyState>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                {storedCompare ? <TableHead className="w-8"><span className="sr-only">Select</span></TableHead> : null}
                <TableHead>Label</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Objects</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {scans.map((s) => (
                <TableRow key={s.id}>
                  {storedCompare ? (
                    <TableCell>
                      <input
                        type="checkbox"
                        aria-label={`Select ${s.label} to compare`}
                        disabled={s.status !== 'ready' || (picked.length >= 2 && !picked.includes(s.id))}
                        checked={picked.includes(s.id)}
                        onChange={(e) =>
                          setPicked((p) => (e.target.checked ? [...p, s.id] : p.filter((x) => x !== s.id)))
                        }
                      />
                    </TableCell>
                  ) : null}
                  <TableCell className="font-medium">
                    {s.status === 'ready' ? (
                      <Link className="underline-offset-2 hover:underline" href={`/w/${slug}/scans/${s.id}`}>
                        {s.label}
                      </Link>
                    ) : (
                      s.label
                    )}
                    {s.status === 'failed' ? (
                      <p className="text-caption font-normal text-muted-foreground">{scanErrorText(s.errorCode)}</p>
                    ) : null}
                  </TableCell>
                  <TableCell>{s.origin === 'hosted' ? 'Hosted scan' : 'Imported file'}</TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(s.status)}>{s.status === 'uploading' ? 'waiting for upload' : s.status}</Badge>
                  </TableCell>
                  <TableCell className="text-right">{s.objectCount?.toLocaleString('en-IN') ?? ''}</TableCell>
                  <TableCell>{dateFmt.format(new Date(s.createdAt))}</TableCell>
                  <TableCell>{dateFmt.format(new Date(s.expiresAt))}</TableCell>
                  <TableCell className="text-right">
                    {canEdit ? (
                      confirmDelete === s.id ? (
                        <span className="inline-flex gap-1">
                          <Button type="button" size="sm" variant="destructive" onClick={() => void remove(s.id)}>
                            Delete scan
                          </Button>
                          <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDelete(null)}>
                            Cancel
                          </Button>
                        </span>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Delete ${s.label}`}
                          onClick={() => setConfirmDelete(s.id)}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      )
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
