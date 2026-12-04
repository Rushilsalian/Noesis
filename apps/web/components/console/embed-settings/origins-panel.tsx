'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import type { EmbedOriginSummary } from '@noesis/shared';
import { Globe } from 'lucide-react';
import { Button } from '@noesis/ui/components/button';
import { TableCell, TableRow } from '@noesis/ui/components/table';
import { Field, ListTable, dangerButton } from '../console-ui';
import { EmptyState, ResourceView, useResource } from '../use-resource';
import { inputClass } from '../../ui';
import { originsApi } from './api';
import { describeOriginError, formatWhen } from './embed-settings-logic';
import { ConfirmDialog } from './modal';

export function OriginsPanel({ workspaceId }: { workspaceId: string }): ReactNode {
  const { state, reload } = useResource(() => originsApi.list(workspaceId));
  const [value, setValue] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [removing, setRemoving] = useState<EmbedOriginSummary | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (value.trim() === '') {
      setError('Enter an origin such as https://app.example.com.');
      return;
    }
    setAdding(true);
    const r = await originsApi.create(workspaceId, value.trim());
    setAdding(false);
    if (!r.ok) {
      setError(describeOriginError(r.error));
      return;
    }
    setValue('');
    // Show the stored (normalised) value back, since it may differ from what was typed.
    setNotice(`Added ${r.data.origin}.`);
    reload();
  }

  async function onRemove() {
    if (!removing) return;
    setRemoveBusy(true);
    setRemoveError(null);
    const r = await originsApi.remove(removing.id);
    setRemoveBusy(false);
    if (!r.ok) {
      setRemoveError(describeOriginError(r.error));
      return;
    }
    setRemoving(null);
    reload();
  }

  return (
    <section aria-labelledby="origins-h" data-testid="origins-panel">
      <h2 id="origins-h" className="text-h3 text-foreground">
        Allowed origins
      </h2>
      <p className="mb-4 mt-1 max-w-prose text-muted-foreground">
        Embeds only load on websites you list here. An empty list blocks all embeds. Each origin must match exactly:
        scheme, host and port, with no path and no wildcards. Use https (http is allowed only for localhost).
      </p>

      <form onSubmit={(e) => void onAdd(e)} noValidate className="mb-4 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <Field
            label="Origin"
            error={error ?? undefined}
            hint="For example https://app.example.com or http://localhost:3000"
          >
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                data-testid="origin-input"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                autoComplete="off"
                inputMode="url"
                spellCheck={false}
                className={inputClass}
              />
            )}
          </Field>
        </div>
        <Button type="submit" disabled={adding} data-testid="add-origin" className="mt-[1.625rem]">
          {adding ? 'Adding…' : 'Add origin'}
        </Button>
      </form>
      <p role="status" aria-live="polite" data-testid="origin-notice" className="mb-4 min-h-5 text-small text-muted-foreground">
        {notice}
      </p>

      <ResourceView state={state} reload={reload} loadingLabel="Loading allowed origins" loadingRows={1} loadingRowHeight={216}>
        {(origins) =>
          origins.length === 0 ? (
            <EmptyState icon={Globe} title="No allowed origins">
              All embeds are blocked until you add at least one origin.
            </EmptyState>
          ) : (
            <ListTable
              caption="Allowed origins"
              testId="origin-list"
              columns={[
                { label: 'Origin' },
                { label: 'Added', hideOnMobile: true },
                { label: 'Actions', srOnly: true, className: 'w-24' },
              ]}
            >
              {origins.map((o) => (
                <TableRow key={o.id} data-testid="origin-row">
                  <TableCell className="px-4 py-3 font-mono text-small break-all whitespace-normal">{o.origin}</TableCell>
                  <TableCell className="hidden px-4 py-3 text-muted-foreground sm:table-cell">
                    {formatWhen(o.createdAt, '')}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    <button
                      type="button"
                      data-testid="remove-origin"
                      aria-label={`Remove ${o.origin}`}
                      onClick={() => {
                        setRemoveError(null);
                        setRemoving(o);
                      }}
                      className={dangerButton}
                    >
                      Remove
                    </button>
                  </TableCell>
                </TableRow>
              ))}
            </ListTable>
          )
        }
      </ResourceView>

      {removing ? (
        <ConfirmDialog
          title="Remove this origin?"
          confirmLabel="Remove origin"
          busy={removeBusy}
          error={removeError}
          onConfirm={() => void onRemove()}
          onCancel={() => setRemoving(null)}
          testId="remove-origin-dialog"
        >
          <p>
            Embeds on <span className="font-mono">{removing.origin}</span> will stop loading on their next request.
          </p>
        </ConfirmDialog>
      ) : null}
    </section>
  );
}
