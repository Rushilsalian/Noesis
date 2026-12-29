'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronsRight, Download, FileCode2, Lightbulb, Loader2 } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import { CLI_VERSION } from '../../lib/sandbox/cli-version';
import { INITIAL_RUN, parseCommand, runScore, tokenize } from '../../lib/sandbox/engine';
import { PACKAGES, type SampleFile, type WorkerReply, type WorkerRequest } from '../../lib/sandbox/pyodide-protocol';
import { LINEAGE_INSTALL } from '../../lib/site';
import { CodeBlock } from '../game/code-block';
import { GameButton } from '../game/fx';
import { Prompt } from './prompt';
import { WindowBar } from './terminal';

const FILES = ['01_tables.sql', '02_load.sql', '03_reports.sql'] as const;

const GOALS = [
  { id: 'scan-files', title: 'Scan the kirana folder', body: 'Build lineage.json from the .sql files.', hint: 'noesis-lineage scan-files kirana -o lineage.json' },
  { id: 'render', title: 'Render the map', body: 'Turn lineage.json into lineage.html, then open it.', hint: 'noesis-lineage render -i lineage.json -o lineage.html' },
  { id: 'impact', title: 'Trace a change', body: 'Ask what depends on dbo.Sales.', hint: 'noesis-lineage impact dbo.Sales' },
] as const;
const CHIPS = ['noesis-lineage', 'scan-files kirana', 'render', 'impact dbo.Sales', '-i lineage.json', '-o lineage.json', '-o lineage.html', '--help'];

/** Commands that need a database or the network, neither of which exists in this tab. */
const BLOCKED: Readonly<Record<string, string>> = {
  scan: 'scan connects to a live database, which a browser tab cannot do. Use scan-files here, and run scan on your own machine.',
  share: 'share uploads a graph to Noesis. It is switched off here: nothing leaves this tab.',
  login: 'login is only needed for share, which is switched off here.',
  logout: 'login is only needed for share, which is switched off here.',
};

type Status = { kind: 'loading'; text: string } | { kind: 'ready' } | { kind: 'busy' } | { kind: 'failed'; message: string };
interface Entry {
  readonly input: string;
  readonly lines: readonly string[];
  readonly ok: boolean;
}

export function RealLineage({ onDone, onFallback }: { onDone: (points: number) => void; onFallback: () => void }) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<Status>({ kind: 'loading', text: 'Downloading Python and the CLI…' });
  const [files, setFiles] = useState<readonly SampleFile[]>([]);
  const [open, setOpen] = useState(0);
  const [log, setLog] = useState<readonly Entry[]>([]);
  const [done, setDone] = useState<readonly string[]>([]);
  const [hints, setHints] = useState(INITIAL_RUN);
  const [html, setHtml] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);
  const worker = useRef<Worker | null>(null);
  const running = useRef('');
  const logBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    const w = new Worker('/sandbox/pyodide-worker.mjs', { type: 'module' });
    worker.current = w;
    const fail = (message: string) => live && setStatus({ kind: 'failed', message });
    w.onerror = () => fail('The Python worker could not start.');
    w.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
      if (!live) return;
      if (data.type === 'progress') setStatus({ kind: 'loading', text: data.text });
      else if (data.type === 'ready') setStatus({ kind: 'ready' });
      else if (data.type === 'failed') fail(data.message);
      else {
        const input = running.current;
        const command = tokenize(input)[1] ?? '';
        const ok = data.code === 0;
        setLog((l) => [...l, { input, lines: data.lines, ok }]);
        setHtml(data.html);
        if (ok && !parseCommand(input).flags.has('--help')) setDone((d) => (d.includes(command) ? d : [...d, command]));
        setStatus({ kind: 'ready' });
      }
    };
    Promise.all(
      FILES.map(async (name): Promise<SampleFile> => {
        const res = await fetch(`/sandbox/kirana/${name}`);
        if (!res.ok) throw new Error(`Could not load ${name}`);
        return { name, text: await res.text() };
      }),
    )
      .then((loaded) => {
        if (!live) return;
        setFiles(loaded);
        w.postMessage({ type: 'load', files: loaded, packages: PACKAGES } satisfies WorkerRequest);
      })
      .catch(() => fail('The sample files could not be downloaded.'));
    return () => {
      live = false;
      w.terminate();
    };
  }, [attempt]);

  useEffect(() => {
    logBox.current?.scrollTo({ top: logBox.current.scrollHeight });
  }, [log]);

  const run = (text: string): boolean => {
    const refuse = (message: string) => {
      setLog((l) => [...l, { input: text, lines: [message], ok: false }]);
      return false;
    };
    let args = tokenize(text);
    if (args[0] === 'uvx') args = args.slice(args[1] === '--from' ? 3 : 1);
    if (args[0] !== 'noesis-lineage') return refuse('This terminal runs noesis-lineage only. Try: noesis-lineage --help');
    const blocked = BLOCKED[args[1] ?? ''];
    if (blocked && !args.includes('--help')) return refuse(blocked);
    running.current = args.join(' ');
    setStatus({ kind: 'busy' });
    worker.current?.postMessage({ type: 'run', args: args.slice(1) } satisfies WorkerRequest);
    return true;
  };

  const download = () => {
    if (!html) return;
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lineage.html';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const goal = GOALS.find((g) => !done.includes(g.id));

  if (status.kind === 'failed') {
    return (
      <div role="alert" className="pn-panel p-6">
        <AlertTriangle className="size-8 text-warning" aria-hidden />
        <h2 className="mt-3 text-h2 font-bold">The real CLI could not run here</h2>
        <p className="mt-1 max-w-2xl text-muted-foreground">
          It needs to download from this site, jsdelivr.net and pypi.org. A firewall or a lost connection can block that. The guided
          terminal needs no download.
        </p>
        <p className="mt-2 break-words font-mono text-caption text-muted-foreground">{status.message.split('\n').at(-1) || status.message}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <GameButton onClick={onFallback}>Use the guided terminal</GameButton>
          <GameButton
            variant="ghost"
            onClick={() => {
              setStatus({ kind: 'loading', text: 'Downloading Python and the CLI…' });
              setAttempt((a) => a + 1);
            }}
          >
            Try again
          </GameButton>
        </div>
      </div>
    );
  }

  const file = files[open];
  return (
    <div className="flex flex-col gap-4">
      <div className="pn-panel p-5">
        <p className="pn-label text-primary">Real run · noesis-lineage {CLI_VERSION}</p>
        <ol className="mt-3 grid gap-3 md:grid-cols-3">
          {GOALS.map((g, i) => {
            const ok = done.includes(g.id);
            return (
              <li key={g.id} className={cn('flex gap-3 rounded-lg p-3', g === goal ? 'bg-primary/15' : 'bg-background/50')}>
                <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-md font-mono text-caption font-bold', ok ? 'bg-success/20 text-success' : 'bg-muted')}>
                  {ok ? <Check className="size-4" role="img" aria-label="Done" /> : i + 1}
                </span>
                <span>
                  <span className="block text-small font-semibold">{g.title}</span>
                  <span className="block text-caption text-muted-foreground">{g.body}</span>
                </span>
              </li>
            );
          })}
        </ol>
        {goal ? (
          hints.hinted.includes(goal.id) ? (
            <p role="status" className="mt-3 flex gap-2 text-small text-warning">
              <Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden /> <code className="break-words">{goal.hint}</code>
            </p>
          ) : (
            <button
              type="button"
              onClick={() => setHints((h) => ({ ...h, hinted: [...h.hinted, goal.id] }))}
              className="mt-3 inline-flex items-center gap-2 rounded-md py-1 text-small text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Lightbulb className="size-4" aria-hidden /> Show the command (−5%)
            </button>
          )
        ) : (
          <GameButton variant="success" className="mt-4" onClick={() => onDone(runScore(hints, 100))}>
            Mission debrief <ChevronsRight className="size-4" aria-hidden />
          </GameButton>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="pn-panel self-start overflow-hidden">
          <WindowBar title="Real terminal · runs in this tab" />
          <div ref={logBox} role="log" aria-label="Terminal output" tabIndex={0} className="h-80 space-y-3 overflow-auto px-4 py-3 font-mono text-caption leading-relaxed focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
            {status.kind === 'loading' ? (
              <p className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> {status.text}
              </p>
            ) : (
              <p className="text-muted-foreground">Ready. Files: kirana/{FILES.join(', kirana/')}</p>
            )}
            {log.map((e, i) => (
              <div key={i}>
                <p className="whitespace-pre-wrap break-words">
                  <span className="text-primary">$</span> {e.input}
                </p>
                <pre className={cn('whitespace-pre-wrap break-words', !e.ok && 'text-danger')}>{e.lines.join('\n')}</pre>
              </div>
            ))}
            {status.kind === 'busy' ? <p className="text-muted-foreground">Running…</p> : null}
          </div>
          <Prompt label="Command" prompt="$" chips={CHIPS} disabled={status.kind !== 'ready'} onSubmit={run} />
        </div>

        <div className="pn-panel self-start overflow-hidden">
          <div role="group" aria-label="Sample files" className="flex flex-wrap gap-1 border-b border-border/70 px-3 py-2">
            {FILES.map((name, i) => (
              <button
                key={name}
                type="button"
                aria-pressed={i === open}
                onClick={() => setOpen(i)}
                className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-caption focus-visible:outline-2 focus-visible:outline-ring', i === open ? 'bg-primary/20' : 'text-muted-foreground hover:text-foreground')}
              >
                <FileCode2 className="size-3.5" aria-hidden /> {name}
              </button>
            ))}
          </div>
          <pre tabIndex={0} aria-label={file?.name ?? 'Sample file'} className="h-96 overflow-auto p-4 font-mono text-caption leading-relaxed focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
            {file?.text ?? 'Loading…'}
          </pre>
        </div>
      </div>

      {html ? (
        <div className="pn-panel p-5">
          <div className="flex flex-wrap items-center gap-3">
            <p className="mr-auto text-h3 font-bold">lineage.html</p>
            <GameButton className="px-4 py-2 text-caption" aria-expanded={showMap} onClick={() => setShowMap((s) => !s)}>
              {showMap ? 'Close the map' : 'Open the map'}
            </GameButton>
            <GameButton variant="ghost" className="px-4 py-2 text-caption" onClick={download}>
              <Download className="size-4" aria-hidden /> Download
            </GameButton>
          </div>
          {showMap ? <iframe title="lineage.html made by the CLI" sandbox="allow-scripts" srcDoc={html} className="mt-4 h-[70svh] w-full lg:h-[36rem] rounded-lg border" /> : null}
        </div>
      ) : null}

      <div className="pn-panel p-5">
        <p className="text-small text-muted-foreground">
          A browser tab cannot connect to a database, so this run reads .sql files. On your own machine, scan the live database instead:
        </p>
        <div className="mt-3">
          <CodeBlock code={`${LINEAGE_INSTALL} scan --server <your-server> --database <your-database> --user report_reader -o lineage.json`} />
        </div>
      </div>
    </div>
  );
}
