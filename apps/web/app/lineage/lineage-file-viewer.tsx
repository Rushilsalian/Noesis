'use client';

import { useCallback, useId, useRef, useState, type DragEvent } from 'react';
import type { LineageGraph } from '@noesis/shared';
import { LineageViewer, markLineageOpen, parseLineageGraph } from '@noesis/lineage-viewer';

/** Files larger than this are refused before reading (the schema caps nodes and edges anyway). */
const MAX_FILE_BYTES = 200 * 1024 * 1024;

type State =
  | { status: 'idle' }
  | { status: 'reading'; fileName: string }
  | { status: 'error'; fileName: string; errors: string[] }
  | { status: 'ready'; fileName: string; graph: LineageGraph };

/**
 * Opens a lineage.json entirely in the browser: FileReader -> JSON.parse -> Zod.
 * There is deliberately no fetch/upload anywhere in this component.
 */
export function LineageFileViewer() {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>({ status: 'idle' });
  const [dragging, setDragging] = useState(false);

  const openFile = useCallback((file: File) => {
    if (file.size > MAX_FILE_BYTES) {
      setState({
        status: 'error',
        fileName: file.name,
        errors: [`This file is ${Math.round(file.size / 1048576)} MB; the viewer opens files up to 200 MB.`],
      });
      return;
    }
    setState({ status: 'reading', fileName: file.name });
    const reader = new FileReader();
    reader.onload = () => {
      // Start of the open measurement: before JSON.parse and validation.
      markLineageOpen();
      const text = typeof reader.result === 'string' ? reader.result : '';
      const outcome = parseLineageGraph(text);
      setState(
        outcome.ok
          ? { status: 'ready', fileName: file.name, graph: outcome.graph }
          : { status: 'error', fileName: file.name, errors: outcome.errors },
      );
    };
    reader.onerror = () => {
      setState({ status: 'error', fileName: file.name, errors: ['The file could not be read.'] });
    };
    reader.readAsText(file);
  }, []);

  function onDrop(event: DragEvent<HTMLElement>): void {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) openFile(file);
  }

  const picker = (
    <input
      ref={inputRef}
      id={inputId}
      type="file"
      accept=".json,application/json"
      className="sr-only"
      onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) openFile(file);
        // Allow re-selecting the same file after an error.
        event.target.value = '';
      }}
    />
  );

  if (state.status === 'ready') {
    return (
      <div
        className="flex h-screen flex-col"
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
      >
        <header className="flex flex-wrap items-center gap-3 border-b border-[var(--border)] px-4 py-2 text-sm">
          <h1 className="font-semibold">Noesis Lineage</h1>
          <span className="truncate text-[var(--muted-foreground)]">{state.fileName}</span>
          <span className="text-[var(--muted-foreground)]">Opened locally; nothing was uploaded.</span>
          {picker}
          <label
            htmlFor={inputId}
            className="ml-auto cursor-pointer rounded-md border border-[var(--border)] px-3 py-1 has-[:focus-visible]:outline-2"
          >
            Open another file
          </label>
        </header>
        <div className="min-h-0 flex-1">
          <LineageViewer graph={state.graph} exportName="lineage" />
        </div>
      </div>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Lineage viewer</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Open a <code>lineage.json</code> produced by <code>noesis-lineage scan</code>. The file is read in your
          browser and is never uploaded.
        </p>
      </div>

      <section
        aria-label="Open a lineage file"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={[
          'rounded-lg border-2 border-dashed p-10 text-center',
          dragging ? 'border-[var(--primary)] bg-[var(--card)]' : 'border-[var(--border)]',
        ].join(' ')}
      >
        {picker}
        {state.status === 'reading' ? (
          <p role="status">Reading {state.fileName}...</p>
        ) : (
          <>
            <p className="mb-3 text-sm">Drag a file here, or</p>
            <label
              htmlFor={inputId}
              className="inline-block cursor-pointer rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)] has-[:focus-visible]:outline-2"
            >
              Choose a file
            </label>
          </>
        )}
      </section>

      {state.status === 'error' ? (
        <div role="alert" className="rounded-md border border-[var(--danger)] p-4 text-sm">
          <p className="font-medium text-[var(--danger)]">Could not open {state.fileName}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {state.errors.map((message, i) => (
              <li key={i}>{message}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </main>
  );
}
