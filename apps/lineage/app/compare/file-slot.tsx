'use client';

import { useId } from 'react';
import { Button } from '@noesis/ui/components/button';
import { FileJson, Upload } from 'lucide-react';
import type { LineageGraph } from '@noesis/shared';

export type SlotState =
  | { status: 'empty' }
  | { status: 'reading'; fileName: string }
  | { status: 'error'; fileName: string; errors: string[] }
  | { status: 'ready'; fileName: string; graph: LineageGraph };

/** One drop target / picker for a lineage.json. */
export function FileSlot({
  title,
  hint,
  state,
  onFile,
}: {
  title: string;
  hint: string;
  state: SlotState;
  onFile(file: File): void;
}) {
  const inputId = useId();
  const errorId = useId();
  return (
    <section
      aria-label={title}
      className="flex min-w-0 flex-col gap-3 rounded-lg border bg-card p-4"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file) onFile(file);
      }}
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <FileJson aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-h3 text-foreground">{title}</h2>
          <p className="text-small text-muted-foreground">{hint}</p>
        </div>
      </div>

      <input
        id={inputId}
        type="file"
        accept=".json,application/json"
        className="sr-only"
        aria-describedby={state.status === 'error' ? errorId : undefined}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.target.value = '';
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant={state.status === 'ready' ? 'outline' : 'default'} className="has-[:focus-visible]:outline-2">
          <label htmlFor={inputId} className="cursor-pointer">
            <Upload aria-hidden="true" />
            {state.status === 'ready' ? 'Choose another file' : 'Choose a file'}
          </label>
        </Button>
        {state.status === 'reading' ? (
          <p role="status" className="text-small text-foreground">
            Reading {state.fileName}...
          </p>
        ) : null}
        {state.status === 'ready' ? (
          <p className="min-w-0 text-small text-foreground">
            <span className="block truncate font-mono" title={state.fileName}>
              {state.fileName}
            </span>
            <span className="text-muted-foreground">
              {state.graph.nodes.length.toLocaleString('en-US')} objects,{' '}
              {state.graph.edges.length.toLocaleString('en-US')} edges, scanned {state.graph.meta.scannedAt}
            </span>
          </p>
        ) : null}
        {state.status === 'empty' ? <p className="text-small text-muted-foreground">or drop it here</p> : null}
      </div>

      {state.status === 'error' ? (
        <div id={errorId} role="alert" className="rounded-sm border border-danger/40 bg-danger/10 p-2 text-small">
          <p className="font-medium text-foreground">Could not open {state.fileName}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
            {state.errors.map((message, i) => (
              <li key={i}>{message}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
