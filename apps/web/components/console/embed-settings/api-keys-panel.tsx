'use client';

import { useReducer, useState, type FormEvent, type ReactNode } from 'react';
import type { ApiKeySummary } from '@noesis/shared';
import { KeyRound } from 'lucide-react';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Button } from '@noesis/ui/components/button';
import { TableCell, TableRow } from '@noesis/ui/components/table';
import { Badge, Field, ListTable, dangerButton } from '../console-ui';
import { EmptyState, ResourceView, useResource } from '../use-resource';
import { inputClass } from '../../ui';
import { apiKeysApi } from './api';
import {
  describeKeyError,
  formatWhen,
  isKeyActive,
  revealReducer,
  shortId,
  sortKeys,
  validateKeyName,
} from './embed-settings-logic';
import { ConfirmDialog, Modal } from './modal';

function RevealDialog({
  name,
  prefix,
  plaintext,
  onClose,
}: {
  name: string;
  prefix: string;
  plaintext: string;
  onClose: () => void;
}): ReactNode {
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle');
  async function copy() {
    try {
      await navigator.clipboard.writeText(plaintext);
      setCopied('copied');
    } catch {
      setCopied('failed');
    }
  }
  return (
    <Modal title="Copy your new API key" onClose={onClose} testId="reveal-dialog">
      <Alert variant="destructive" className="mb-3">
        <AlertDescription>
          You will not see this key again. Copy it now and store it in your server secret manager. If you lose it,
          revoke it and create a new one.
        </AlertDescription>
      </Alert>
      <p className="mb-1 text-muted-foreground">
        {name} <span className="font-mono">({prefix}…)</span>
      </p>
      <code
        data-testid="plaintext-key"
        className="mb-3 block select-all break-all rounded-md border bg-muted p-3 font-mono text-sm"
      >
        {plaintext}
      </code>
      <p className="mb-4 text-muted-foreground">
        Use it only on your server to mint embed tokens. Never put it in browser code.
      </p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span role="status" aria-live="polite" className="mr-auto text-small text-muted-foreground">
          {copied === 'copied'
            ? 'Copied to clipboard.'
            : copied === 'failed'
              ? 'Copy failed. Select the key and copy it manually.'
              : ''}
        </span>
        <Button type="button" variant="outline" onClick={() => void copy()} data-testid="copy-key">
          Copy key
        </Button>
        <Button type="button" onClick={onClose} data-testid="close-reveal">
          I have saved it
        </Button>
      </div>
    </Modal>
  );
}

export function ApiKeysPanel({ workspaceId }: { workspaceId: string }): ReactNode {
  const { state, reload } = useResource(() => apiKeysApi.list(workspaceId));
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // The plaintext lives only in this reducer state and is dropped when the dialog closes.
  const [reveal, dispatch] = useReducer(revealReducer, null);
  const [revoking, setRevoking] = useState<ApiKeySummary | null>(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    const err = validateKeyName(name);
    setNameError(err);
    setFormError(null);
    if (err) return;
    setCreating(true);
    const r = await apiKeysApi.create(workspaceId, name.trim());
    setCreating(false);
    if (!r.ok) {
      setFormError(describeKeyError(r.error));
      return;
    }
    setName('');
    dispatch({
      type: 'show',
      reveal: { name: r.data.key.name, prefix: r.data.key.prefix, plaintext: r.data.plaintext },
    });
    reload();
  }

  async function onRevoke() {
    if (!revoking) return;
    setRevokeBusy(true);
    setRevokeError(null);
    const r = await apiKeysApi.revoke(revoking.id);
    setRevokeBusy(false);
    if (!r.ok) {
      setRevokeError(describeKeyError(r.error));
      return;
    }
    setRevoking(null);
    reload();
  }

  return (
    <section aria-labelledby="api-keys-h" data-testid="api-keys-panel" className="mb-10">
      <h2 id="api-keys-h" className="text-h3 text-foreground">
        API keys
      </h2>
      <p className="mb-4 mt-1 max-w-prose text-muted-foreground">
        Your backend uses an API key to mint short-lived embed tokens. A key is shown once, when it is created.
      </p>

      <form onSubmit={(e) => void onCreate(e)} noValidate className="mb-4 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <Field
            label="Key name"
            hint="A label to recognise this key, such as Production backend."
            error={nameError ?? undefined}
          >
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                data-testid="key-name"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                autoComplete="off"
                className={inputClass}
              />
            )}
          </Field>
        </div>
        <Button type="submit" disabled={creating} data-testid="create-key" className="mt-[1.625rem]">
          {creating ? 'Creating…' : 'Create key'}
        </Button>
      </form>
      {formError ? (
        <Alert variant="destructive" data-testid="create-key-error" className="mb-4">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}

      <ResourceView state={state} reload={reload} loadingLabel="Loading API keys" loadingRows={1} loadingRowHeight={216}>
        {(keys) =>
          keys.length === 0 ? (
            <EmptyState icon={KeyRound} title="No API keys yet">
              Create a key to start minting embed tokens from your server.
            </EmptyState>
          ) : (
            <ListTable
              caption="API keys"
              testId="key-list"
              columns={[
                { label: 'Key' },
                { label: 'Created', hideOnMobile: true },
                { label: 'Last used', hideOnMobile: true },
                { label: 'Status' },
                { label: 'Actions', srOnly: true, className: 'w-24' },
              ]}
            >
              {sortKeys(keys).map((k) => (
                <TableRow key={k.id} data-testid="key-row">
                  <TableCell className="px-4 py-3">
                    <p className="break-words font-medium text-foreground">{k.name}</p>
                    <p className="font-mono text-small text-muted-foreground">{k.prefix}…</p>
                  </TableCell>
                  <TableCell className="hidden px-4 py-3 text-muted-foreground sm:table-cell">
                    {formatWhen(k.createdAt, '')} by <span title={k.createdBy ?? undefined}>{shortId(k.createdBy)}</span>
                  </TableCell>
                  <TableCell className="hidden px-4 py-3 text-muted-foreground sm:table-cell">
                    {formatWhen(k.lastUsedAt, 'never')}
                    {k.revokedAt ? ` · Revoked ${formatWhen(k.revokedAt, '')}` : ''}
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <Badge tone={isKeyActive(k) ? 'ok' : 'bad'} testId="key-status">
                      {isKeyActive(k) ? 'Active' : 'Revoked'}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    {isKeyActive(k) ? (
                      <button
                        type="button"
                        data-testid="revoke-key"
                        aria-label={`Revoke ${k.name}`}
                        onClick={() => {
                          setRevokeError(null);
                          setRevoking(k);
                        }}
                        className={dangerButton}
                      >
                        Revoke
                      </button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </ListTable>
          )
        }
      </ResourceView>

      {reveal ? <RevealDialog {...reveal} onClose={() => dispatch({ type: 'close' })} /> : null}
      {revoking ? (
        <ConfirmDialog
          title="Revoke this API key?"
          confirmLabel="Revoke key"
          busy={revokeBusy}
          error={revokeError}
          onConfirm={() => void onRevoke()}
          onCancel={() => setRevoking(null)}
          testId="revoke-dialog"
        >
          <p>
            <strong>{revoking.name}</strong> <span className="font-mono">({revoking.prefix}…)</span> will stop working
            immediately. Tokens already minted with this key stop working on their next request, so embedded dashboards
            will show an error until your backend mints new tokens with another key. This cannot be undone.
          </p>
        </ConfirmDialog>
      ) : null}
    </section>
  );
}
