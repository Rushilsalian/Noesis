import { StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import ViewerWorker from '../worker/viewer.worker?worker&inline';
import { createWorkerEngine } from '../layout/engines';
import { LineageViewerCore } from '../lineage-viewer-core';
import { createForceRunner, createWorkerPool, parseGraphInWorker, type ParseResult } from '../worker/clients';
import type { ParseStage } from '../worker/protocol';
import { markLineageOpen } from '../perf';
import '../styles.css';

// One inlined worker source serves parsing, ELK layout and ForceAtlas2. Each instance is started
// from a blob: URL (allowed by `worker-src blob:`); the CSP stays `connect-src 'none'`.
const pool = createWorkerPool(() => new ViewerWorker());
const createWorker = (): Worker => pool.take();

function createEngine() {
  return createWorkerEngine(createWorker);
}

function createForce() {
  return createForceRunner(createWorker);
}

const STAGE_TEXT: Record<ParseStage, string> = {
  reading: 'Reading the embedded graph...',
  parsing: 'Parsing JSON...',
  validating: 'Checking the graph against the schema...',
};

function Message({ title, lines }: { title: string; lines: readonly string[] }): ReactNode {
  return (
    <main className="mx-auto max-w-2xl p-8 text-foreground">
      <h1 className="text-h2">{title}</h1>
      <ul role="alert" className="mt-3 list-disc space-y-1 pl-5 text-small">
        {lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </main>
  );
}

type Loaded =
  | { status: 'loading'; stage: ParseStage }
  | { status: 'done'; result: ParseResult };

function App({ text, erDiagram }: { text: string; erDiagram: boolean }): ReactNode {
  const empty = text.trim() === '';
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading', stage: 'reading' });

  useEffect(() => {
    if (empty) return undefined;
    const controller = new AbortController();
    parseGraphInWorker(text, {
      createWorker,
      signal: controller.signal,
      onProgress: (stage) => setLoaded({ status: 'loading', stage }),
    }).then(
      (result) => setLoaded({ status: 'done', result }),
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setLoaded({
          status: 'done',
          result: { ok: false, errors: [error instanceof Error ? error.message : 'The graph could not be read.'] },
        });
      },
    );
    return () => controller.abort();
  }, [text, empty]);

  if (empty) {
    return (
      <Message
        title="No lineage data in this file"
        lines={['This viewer expects a graph embedded by "noesis-lineage render".']}
      />
    );
  }
  if (loaded.status === 'loading') {
    return (
      <main className="mx-auto flex h-full max-w-2xl flex-col justify-center gap-3 p-8 text-foreground">
        <h1 className="text-h2">Opening the lineage graph</h1>
        <p role="status" className="text-small text-muted-foreground">
          {STAGE_TEXT[loaded.stage]}
        </p>
        <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
        </div>
      </main>
    );
  }
  const outcome = loaded.result;
  if (!outcome.ok) return <Message title="This lineage file cannot be opened" lines={outcome.errors} />;
  const { meta } = outcome.graph;
  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b bg-card px-3 py-2">
        <h1 className="text-h3">
          Lineage
          {meta.databaseName ? <span className="ml-2 font-mono font-normal">{meta.databaseName}</span> : null}
        </h1>
        <p className="text-small text-muted-foreground">scanned {meta.scannedAt}</p>
        <ThemeToggle className="ml-auto" />
      </header>
      <main className="min-h-0 flex-1">
        <LineageViewerCore
          graph={outcome.graph}
          createEngine={createEngine}
          createForceRunner={createForce}
          sha256={outcome.sha256}
          exportName="lineage"
          erDiagram={erDiagram}
        />
      </main>
    </div>
  );
}

const container = document.getElementById('root');
if (container) {
  // One worker for parsing, one for the ELK layout that follows; both boot while the page starts up.
  pool.prewarm(2);
  // Start of the open measurement: before JSON.parse and validation.
  markLineageOpen();
  const data = document.getElementById('noesis-lineage-data');
  const text = data?.textContent ?? '';
  createRoot(container).render(
    <StrictMode>
      <App text={text} erDiagram={data?.dataset.erDiagram !== 'off'} />
    </StrictMode>,
  );
}
