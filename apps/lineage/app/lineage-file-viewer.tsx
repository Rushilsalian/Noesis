'use client';

import { useCallback, useId, useRef, useState, type DragEvent } from 'react';
import type { LineageGraph } from '@noesis/shared';
import { Button } from '@noesis/ui/components/button';
import { ErrorState } from '@noesis/ui/layout/states';
import { AppBrandFooter, DEFAULT_STUDIO_URL } from '@noesis/ui/brand/app-brand';
import { ProductLockup } from '@noesis/ui/brand/product-lockup';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import { FileJson, Upload } from 'lucide-react';
import { LineageViewer, markLineageOpen, parseGraphFile, type ParseStage } from '@noesis/lineage-viewer';
import { LineageHeader, LineageNav } from './lineage-header';

/** Files larger than this are refused before reading (the schema caps nodes and edges anyway). */
const MAX_FILE_BYTES = 200 * 1024 * 1024;

type State =
  | { status: 'idle' }
  | { status: 'reading'; fileName: string; stage: ParseStage }
  | { status: 'error'; fileName: string; errors: string[] }
  | { status: 'ready'; fileName: string; graph: LineageGraph; sha256: string | null };

const STAGE_TEXT: Record<ParseStage, string> = {
  reading: 'Reading',
  parsing: 'Parsing',
  validating: 'Checking',
};

/**
 * Opens a lineage.json entirely in the browser: a Web Worker reads, hashes, parses and Zod-validates it.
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
    setState({ status: 'reading', fileName: file.name, stage: 'reading' });
    // Start of the open measurement: before parsing and validation.
    markLineageOpen();
    parseGraphFile(file, {
      onProgress: (stage) => setState({ status: 'reading', fileName: file.name, stage }),
    }).then(
      (outcome) =>
        setState(
          outcome.ok
            ? { status: 'ready', fileName: file.name, graph: outcome.graph, sha256: outcome.sha256 }
            : { status: 'error', fileName: file.name, errors: outcome.errors },
        ),
      () => setState({ status: 'error', fileName: file.name, errors: ['The file could not be read.'] }),
    );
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
      <div className="flex h-screen flex-col bg-background" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
        <LineageHeader
          current="viewer"
          name={state.fileName}
          note="Opened locally; nothing was uploaded."
          actions={
            <>
              {picker}
              <Button asChild variant="outline" className="has-[:focus-visible]:outline-2">
                <label htmlFor={inputId} className="cursor-pointer">
                  <Upload aria-hidden="true" />
                  Open another file
                </label>
              </Button>
            </>
          }
        />
        <main className="min-h-0 flex-1">
          <LineageViewer graph={state.graph} sha256={state.sha256} exportName="lineage" />
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="flex items-center gap-3 border-b bg-card px-4 py-2">
        <ProductLockup slug="lineage" name="Lineage" family="data" size="sm" />
        <div className="ml-auto flex items-center gap-3">
          <LineageNav current="viewer" />
          <a
            href={`${DEFAULT_STUDIO_URL}/products`}
            className="hidden text-caption text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
          >
            All Noesis products
          </a>
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-4 py-10 sm:px-6">
        <div>
          <h1 className="text-h2 text-foreground">Lineage viewer</h1>
          <p className="mt-2 text-muted-foreground">
            Open a <code className="rounded-sm bg-muted px-1 font-mono text-small">lineage.json</code> produced by{' '}
            <code className="rounded-sm bg-muted px-1 font-mono text-small">noesis-lineage scan</code>. The file is read
            in your browser and is never uploaded.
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
            'flex flex-col items-center gap-3 rounded-lg border-2 border-dashed px-6 py-12 text-center transition-colors',
            dragging ? 'border-primary bg-accent' : 'border-input bg-card',
          ].join(' ')}
        >
          {picker}
          <span className="inline-flex size-10 items-center justify-center rounded-md bg-muted text-muted-foreground">
            <FileJson aria-hidden="true" className="size-5" />
          </span>
          {state.status === 'reading' ? (
            <p role="status" className="text-foreground">
              {STAGE_TEXT[state.stage]} {state.fileName}...
            </p>
          ) : (
            <>
              <p className="text-small text-muted-foreground">Drag a file here, or</p>
              <Button asChild size="lg" className="has-[:focus-visible]:outline-2">
                <label htmlFor={inputId} className="cursor-pointer">
                  <Upload aria-hidden="true" />
                  Choose a file
                </label>
              </Button>
            </>
          )}
        </section>

        {state.status === 'error' ? (
          <ErrorState title={`Could not open ${state.fileName}`} className="items-start text-left">
            <ul className="list-disc space-y-1 pl-5 text-small">
              {state.errors.map((message, i) => (
                <li key={i}>{message}</li>
              ))}
            </ul>
          </ErrorState>
        ) : null}
      </main>
      <AppBrandFooter productName="Lineage" />
    </div>
  );
}
