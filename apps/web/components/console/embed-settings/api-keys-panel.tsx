'use client';

import { useReducer, useState, type FormEvent, type ReactNode } from 'react';
import type { ApiKeySummary } from '@noesis/shared';
import { Badge, Field, secondaryButton } from '../console-ui';
import { EmptyState, ResourceView, useResource } from '../use-resource';
import { buttonClass, inputClass } from '../../ui';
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
      <p role="alert" className="mb-3 rounded-md border border-danger p-3 text-sm text-danger">
        You will not see this key again. Copy it now and store it in your server secret manager. If you lose it, revoke
        it and create a new one.
      </p>
      <p className="mb-1 text-sm text-muted-foreground">
        {name} <span className="font-mono">({prefix}…)</span>
      </p>
      <code
        data-testid="plaintext-key"
        className="mb-3 block select-all break-all rounded-md border border-border bg-card p-3 font-mono text-sm"
      >
        {plaintext}
      </code>
      <p className="mb-4 text-sm text-muted-foreground">
        Use it only on your server to mint embed tokens. Never put it in browser code.
      </p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span role="status" aria-live="polite" className="mr-auto text-sm text-muted-foreground">
          {copied === 'copied'
            ? 'Copied to clipboard.'
            : copied === 'failed'
              ? 'Copy failed. Select the key and copy it manually.'
              : ''}
        </span>
        <button type="button" onClick={() => void copy()} data-testid="copy-key" className={secondaryButton}>
          Copy key
        </button>
        <button type="button" onClick={onClose} data-testid="close-reveal" className={buttonClass}>
          I have saved it
        </button>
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
      <h2 id="api-keys-h" className="text-lg font-semibold">
        API keys
      </h2>
      <p className="mb-4 mt-1 text-sm text-muted-foreground">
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
        <button type="submit" disabled={creating} data-testid="create-key" className={`${buttonClass} mt-[1.625rem]`}>
          {creating ? 'Creating…' : 'Create key'}
        </button>
      </form>
      {formError ? (
        <p role="alert" data-testid="create-key-error" className="mb-4 text-sm text-danger">
          {formError}
        </p>
      ) : null}

      <ResourceView state={state} reload={reload} loadingLabel="Loading API keys">
        {(keys) =>
          keys.length === 0 ? (
            <EmptyState title="No API keys yet">
              Create a key to start minting embed tokens from your server.
            </EmptyState>
          ) : (
            <ul className="flex flex-col gap-3" data-testid="key-list">
              {sortKeys(keys).map((k) => (
                <li
                  key={k.id}
                  data-testid="key-row"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-4"
                >
                  <div className="min-w-0">
                    <p className="break-words font-medium">
                      {k.name} <span className="font-mono text-sm text-muted-foreground">{k.prefix}…</span>
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Created {formatWhen(k.createdAt, '')} by{' '}
                      <span title={k.createdBy ?? undefined}>{shortId(k.createdBy)}</span>
                      {' · '}Last used {formatWhen(k.lastUsedAt, 'never')}
                      {k.revokedAt ? ` · Revoked ${formatWhen(k.revokedAt, '')}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={isKeyActive(k) ? 'ok' : 'bad'} testId="key-status">
                      {isKeyActive(k) ? 'Active' : 'Revoked'}
                    </Badge>
                    {isKeyActive(k) ? (
                      <button
                        type="button"
                        data-testid="revoke-key"
                        aria-label={`Revoke ${k.name}`}
                        onClick={() => {
                          setRevokeError(null);
                          setRevoking(k);
                        }}
                        className="rounded-md border border-danger px-3 py-1.5 text-sm text-danger hover:bg-card"
                      >
                        Revoke
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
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
