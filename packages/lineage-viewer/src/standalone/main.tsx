import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import LayoutWorker from '../layout/layout.worker?worker&inline';
import { createWorkerEngine } from '../layout/engines';
import { LineageViewerCore } from '../lineage-viewer-core';
import { parseLineageGraph } from '../parse';
import { markLineageOpen } from '../perf';
import '../styles.css';

function createEngine() {
  // The worker source is inlined and started from a blob: URL (allowed by `worker-src blob:`).
  return createWorkerEngine(() => new LayoutWorker());
}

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

function App({ text }: { text: string }): ReactNode {
  if (text.trim() === '') {
    return (
      <Message
        title="No lineage data in this file"
        lines={['This viewer expects a graph embedded by "noesis-lineage render".']}
      />
    );
  }
  const outcome = parseLineageGraph(text);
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
        <LineageViewerCore graph={outcome.graph} createEngine={createEngine} exportName="lineage" />
      </main>
    </div>
  );
}

const container = document.getElementById('root');
if (container) {
  // Start of the open measurement: before JSON.parse and validation.
  markLineageOpen();
  const text = document.getElementById('noesis-lineage-data')?.textContent ?? '';
  createRoot(container).render(
    <StrictMode>
      <App text={text} />
    </StrictMode>,
  );
}
